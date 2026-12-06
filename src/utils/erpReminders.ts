/**
 * ============================================================================
 * ERP PROAKTIV AI ESLATMA TIZIMI (ADMIN, OSHPAZ, MENEJER UCHUN)
 * ============================================================================
 * Ushbu modul tizimdagi har bir rol o'z vazifasini o'z vaqtida bajarmasa
 * (masalan: Admin 20:00 menyuni kiritmasa, to'lov holatini belgilamasa,
 * Oshpaz kun yakuni sarf hisobotini yubormasa yoki omborda muddat/qoldiq
 * muammosi chiqsa) AI agent Telegram orqali xabardor qilishi uchun
 * toza (pure) mantiqni hisoblaydi.
 *
 * Muhim: Har bir eslatma bir kunda faqat 1 marta yuborilishi uchun
 * kunlik takrorlanmas kalit (`dedupKey = YYYY-MM-DD:reminder_id`) qaytaradi.
 */

import {
  FoodCalculatorItem,
  GroupOrder,
  InventoryItem,
  KitchenUsageReport,
} from '../types';
import { ParsedDailyMenuResult } from './menuParser';
import { resolveGroupOrderPaymentStatus } from './calculator';

export interface ScheduledTelegramReminder {
  id: string;
  dedupKey: string; // Masalan: "2026-12-06:admin_evening_menu" (kunda 1 marta spam bo'lmasligi uchun)
  targetRole: 'admin' | 'head_chef' | 'manager';
  severity: 'info' | 'warning' | 'critical';
  messageHtml: string;
}

export interface EvaluateRemindersInput {
  tashkentDateKey: string; // YYYY-MM-DD (Asia/Tashkent)
  tashkentHour: number; // 0..23
  tashkentMinute: number; // 0..59
  lastKollektivMenu: ParsedDailyMenuResult | null;
  foodItems: FoodCalculatorItem[];
  groupOrders: GroupOrder[];
  inventory: InventoryItem[];
  usageReports: KitchenUsageReport[];
  alreadySentKeys: Set<string> | string[];
}

import { getTashkentClockParts } from './tashkentTime';
export { getTashkentClockParts };

/**
 * Ombordagi yaroqlilik muddati yaqinlashgan yoki tugagan mahsulotlarni tekshiradi.
 */
export function findExpiringOrLowInventory(
  inventory: InventoryItem[],
  tashkentDateKey: string
): {
  expired: InventoryItem[];
  expiringSoon: InventoryItem[];
  lowStock: InventoryItem[];
} {
  const refMs = Date.parse(`${tashkentDateKey}T00:00:00Z`);
  const expired: InventoryItem[] = [];
  const expiringSoon: InventoryItem[] = [];
  const lowStock: InventoryItem[] = [];

  for (const item of inventory) {
    if (item.current_stock <= item.min_stock_alert) {
      lowStock.push(item);
    }
    if (item.expiry_date && /^\d{4}-\d{2}-\d{2}/.test(item.expiry_date)) {
      const expMs = Date.parse(`${item.expiry_date.slice(0, 10)}T00:00:00Z`);
      if (Number.isFinite(expMs) && Number.isFinite(refMs)) {
        const diffDays = Math.ceil((expMs - refMs) / (1000 * 60 * 60 * 24));
        if (diffDays <= 0) {
          expired.push(item);
        } else if (diffDays <= 3) {
          expiringSoon.push(item);
        }
      }
    }
  }

  return { expired, expiringSoon, lowStock };
}

/**
 * Joriy ERP holatiga qarab qaysi rollarga AI Telegram eslatmasi yuborilishi
 * kerakligini aniqlaydi. Dastur ma'lumotsiz bo'lsa ham xato qilmaydi — faqat
 * tegishli eslatmalarni shakllantiradi.
 */
export function evaluateScheduledTelegramReminders(
  input: EvaluateRemindersInput
): ScheduledTelegramReminder[] {
  const {
    tashkentDateKey,
    tashkentHour,
    lastKollektivMenu,
    foodItems,
    groupOrders,
    inventory,
    usageReports,
    alreadySentKeys,
  } = input;

  const sentSet =
    alreadySentKeys instanceof Set ? alreadySentKeys : new Set(alreadySentKeys);
  const reminders: ScheduledTelegramReminder[] = [];

  const pushIfNotSent = (item: Omit<ScheduledTelegramReminder, 'dedupKey'>) => {
    const dedupKey = `${tashkentDateKey}:${item.id}`;
    if (!sentSet.has(dedupKey)) {
      reminders.push({ ...item, dedupKey });
    }
  };

  // 1. ADMIN: Soat 20:00 dan keyin ertangi Kollektiv menyusi kiritilmagan bo'lsa eslatish
  if (tashkentHour >= 20 && !lastKollektivMenu) {
    pushIfNotSent({
      id: 'admin_evening_menu',
      targetRole: 'admin',
      severity: 'warning',
      messageHtml:
        `⏰ <b>AI Eslatma (Admin • 20:00):</b>\n\n` +
        `Ertangi kun uchun <b>Kollektiv menyusi</b> hali kiritilmadi!\n` +
        `Iltimos, guruhga yoki botga <code>Setli / Bittali / Itogo</code> ko‘rinishida ertangi menyuni yuboring — Oshpaz va Ombor rejasi shunga qarab hisoblanadi.`,
    });
  }

  // 2. ADMIN: Menyu kiritilgan, lekin Setli + Bittali != Itogo arifmetik xatosi bo'lsa
  if (lastKollektivMenu?.discrepancies && lastKollektivMenu.discrepancies.length > 0) {
    const badList = lastKollektivMenu.discrepancies
      .slice(0, 4)
      .map((d) => `• ${d}`)
      .join('\n');
    pushIfNotSent({
      id: 'admin_menu_discrepancy',
      targetRole: 'admin',
      severity: 'critical',
      messageHtml:
        `⚠️ <b>AI Nazorat (Menyu Xatoligi):</b>\n\n` +
        `Oxirgi kiritilgan Kollektiv menyusida sonlar teng chiqmadi:\n${badList}\n\n` +
        `Iltimos, sonlarni tekshirib qayta yuboring.`,
    });
  }

  // 3. ADMIN: Soat 15:00 dan keyin "Kutilmoqda" holatida qolgan zakazlar uchun eslatma
  const pendingOrders = groupOrders.filter(
    (o) => o.status !== 'cancelled' && resolveGroupOrderPaymentStatus(o) === 'pending'
  );
  if (tashkentHour >= 15 && pendingOrders.length > 0) {
    const preview = pendingOrders
      .slice(0, 3)
      .map((o) => `• ${o.orderNumber}${o.clientUsername ? ` (@${o.clientUsername})` : ''}`)
      .join('\n');
    pushIfNotSent({
      id: 'admin_pending_payments',
      targetRole: 'admin',
      severity: 'info',
      messageHtml:
        `💳 <b>AI Eslatma (Admin • Hisob bo‘limi):</b>\n\n` +
        `Hozirda <b>${pendingOrders.length} ta</b> zakaz to‘lov holati belgilanmagan (⏳ Kutilmoqda):\n${preview}\n\n` +
        `Mini App → <b>💳 Hisob</b> bo‘limidan Naqt / Karta / Qarz holatini belgilang (Menejer kassasida ko‘rinishi uchun).`,
    });
  }

  // 4. OSHPAZ: Ish kuni faol bo'lsa (menyu yoki zakaz bor) va 17:00 dan keyin sarf hisoboti topshirilmagan bo'lsa
  const hasKitchenActivity = foodItems.length > 0 || groupOrders.length > 0;
  const todayUsage = usageReports.find((r) => r.date === tashkentDateKey);
  if (tashkentHour >= 17 && hasKitchenActivity && !todayUsage) {
    pushIfNotSent({
      id: 'chef_evening_usage',
      targetRole: 'head_chef',
      severity: 'warning',
      messageHtml:
        `👨‍🍳 <b>AI Eslatma (Bosh Oshpaz):</b>\n\n` +
        `Kun yakuni yaqinlashmoqda, ammo <b>Xomashyo & Sarf hisoboti</b> hali Menejerga yuborilmagan.\n` +
        `Iltimos, tayyorlangan porsiyalar hamda qo‘shimcha mahsulotlarni (yog‘, tuz, sut, idish) kiritib Menejerga yuboring.`,
    });
  }

  // 5. OSHPAZ & MENEJER: Yaroqlilik muddati tugagan yoki 3 kunda tugaydigan mahsulotlar (FIFO)
  const { expired, expiringSoon, lowStock } = findExpiringOrLowInventory(
    inventory,
    tashkentDateKey
  );
  if (expired.length > 0 || expiringSoon.length > 0) {
    const expNames = expired
      .slice(0, 3)
      .map((i) => `🔴 ${i.name} (muddati o‘tgan: ${i.expiry_date})`)
      .join('\n');
    const soonNames = expiringSoon
      .slice(0, 3)
      .map((i) => `🟡 ${i.name} (muddati: ${i.expiry_date})`)
      .join('\n');
    pushIfNotSent({
      id: 'chef_expiring_stock',
      targetRole: 'head_chef',
      severity: expired.length > 0 ? 'critical' : 'warning',
      messageHtml:
        `⏳ <b>AI Ombor Nazorati (Yaroqlilik Muddati):</b>\n\n` +
        `${[expNames, soonNames].filter(Boolean).join('\n')}\n\n` +
        `<i>Tezroq ishlatish (FIFO) yoki ombor holatini tekshirish tavsiya etiladi.</i>`,
    });
  }

  // 6. MENEJER: Oshpaz hisobot yuborgan, lekin Menejer hali tasdiqlamagan bo'lsa
  const waitingManagerReports = usageReports.filter(
    (r) => r.status === 'pending_approval'
  );
  if (waitingManagerReports.length > 0) {
    pushIfNotSent({
      id: 'manager_pending_approval',
      targetRole: 'manager',
      severity: 'warning',
      messageHtml:
        `📋 <b>AI Eslatma (Menejer):</b>\n\n` +
        `Oshpaz tomonidan <b>${waitingManagerReports.length} ta</b> kunlik sarf hisoboti tasdiqlash uchun yuborilgan.\n` +
        `Menejer paneli → <b>Markaziy ombor</b> bo‘limidan tasdiqlang (ombordan avtomatik yechiladi).`,
    });
  }

  // 7. MENEJER: Kam qolgan mahsulotlar haqida ertalabki/kunduzgi ogohlantirish
  if (lowStock.length > 0) {
    const listText = lowStock
      .slice(0, 5)
      .map((i) => `• ${i.name}: <b>${i.current_stock} ${i.unit}</b> (min: ${i.min_stock_alert})`)
      .join('\n');
    pushIfNotSent({
      id: 'manager_low_stock',
      targetRole: 'manager',
      severity: 'critical',
      messageHtml:
        `📦 <b>AI Ombor Ogohlantirishi (Kamomad):</b>\n\n` +
        `${lowStock.length} ta mahsulot xavfsiz chegaradan kam:\n${listText}`,
    });
  }

  return reminders;
}
