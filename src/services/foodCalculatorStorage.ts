import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  FoodCalculatorItem,
  GroupOrder,
  BranchDispatchRecord,
  CounterLog,
  CounterOutputItem,
  CashTransaction,
  LavkaWeeklyDishRecord,
  InventoryItem,
  TelegramAccessConfig,
  KitchenUsageReport,
} from '../types';
import { getTashkentDateKey, getTashkentDateTimeDisplay } from '../utils/tashkentTime';
import { DemoSeedBundle } from '../data/demoSeedData';
import { ParsedDailyMenuResult } from '../utils/menuParser';
import { aggregateLavkaWeeklyHistory } from '../utils/groupOrderParser';

/**
 * Firestore undefined qiymatlarni qabul qilmaydi, shuning uchun ularni rekursiv tozalash kerak.
 */
function cleanData<T>(obj: T): T {
  if (obj === null || obj === undefined) return null as any;
  if (Array.isArray(obj)) {
    return obj.map(cleanData) as any;
  }
  if (typeof obj === 'object') {
    const res: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj as Record<string, any>)) {
      if (v !== undefined) {
        res[k] = cleanData(v);
      }
    }
    return res as any;
  }
  return obj;
}

export interface StoredFoodCalculatorPlan {
  id: string;
  date: string;
  total_planned: number;
  total_sold: number;
  total_revenue: number;
  status: 'active' | 'archived';
  foods: FoodCalculatorItem[];
  group_orders: GroupOrder[];
  last_kollektiv_menu?: ParsedDailyMenuResult | null;
  branch_transfers: BranchDispatchRecord[];
  counter_logs?: CounterLog[];
  counter_output?: Record<string, CounterOutputItem>;
  updated_at: string;
}

/**
 * Firestore'dan ko'rsatilgan sana bo'yicha joriy reja va qoldiqlarni yuklash
 */
export async function loadStateFromFirestore(dateKey: string): Promise<StoredFoodCalculatorPlan | null> {
  try {
    const planRef = doc(db, 'daily_production_plans', dateKey);
    const snap = await getDoc(planRef);
    if (snap.exists()) {
      console.log(`[Firestore] ${dateKey} sanasi bo‘yicha ma’lumotlar bazadan muvaffaqiyatli yuklandi.`);
      return snap.data() as StoredFoodCalculatorPlan;
    }
    return null;
  } catch (err: any) {
    console.warn(`[Firestore] loadState ogohlantirish (${dateKey}):`, err.message);
    return null;
  }
}

export function subscribeDailyProductionPlan(
  dateKey: string,
  onUpdate: (plan: StoredFoodCalculatorPlan | null) => void
): () => void {
  try {
    const planRef = doc(db, 'daily_production_plans', dateKey);
    return onSnapshot(
      planRef,
      (snap) => {
        if (snap.exists()) {
          onUpdate(snap.data() as StoredFoodCalculatorPlan);
        } else {
          onUpdate(null);
        }
      },
      (err) => {
        console.warn(`[Firestore] subscribeDailyProductionPlan ogohlantirish (${dateKey}):`, err.message);
      }
    );
  } catch (err: any) {
    console.warn(`[Firestore] subscribeDailyProductionPlan ulanish xatosi (${dateKey}):`, err.message);
    return () => {};
  }
}

/**
 * Reja, qoldiqlar va buyurtmalarni Firestore'ga saqlash
 */
export async function saveStateToFirestore(data: StoredFoodCalculatorPlan): Promise<boolean> {
  try {
    const planRef = doc(db, 'daily_production_plans', data.date);
    await setDoc(planRef, cleanData(data), { merge: true });
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] saveState ogohlantirish (${data.date}):`, err.message);
    return false;
  }
}

/**
 * Har bir yangi Telegram guruh zakazini alohida `group_orders/{orderId}` to'plamiga yozish
 */
export async function saveGroupOrderToFirestore(order: GroupOrder): Promise<boolean> {
  try {
    const orderRef = doc(db, 'group_orders', order.id);
    await setDoc(orderRef, cleanData(order), { merge: true });
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] saveGroupOrder ogohlantirish (${order.id}):`, err.message);
    return false;
  }
}

export async function deleteGroupOrderFromFirestore(orderId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'group_orders', orderId));
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] deleteGroupOrder ogohlantirish (${orderId}):`, err.message);
    return false;
  }
}

/**
 * GroupOrder qarz (Qarzga oldi / Qarz yopildi) maydonlarini Firestore'ga saqlash
 */
export async function saveGroupOrderDebtStatusToFirestore(
  orderId: string,
  patch: Partial<Pick<GroupOrder, 'isDebt' | 'debtAmount' | 'debtNote' | 'debtMarkedAt' | 'debtSettled' | 'debtSettledAt'>>
): Promise<boolean> {
  return saveGroupOrderPaymentStatusToFirestore(orderId, patch);
}

/**
 * GroupOrder to'lov statusi (Naqt / Karta / Qarz / Kutilmoqda), summa va @username maydonlarini saqlash
 */
export async function saveGroupOrderPaymentStatusToFirestore(
  orderId: string,
  patch: Partial<
    Pick<
      GroupOrder,
      | 'clientUsername'
      | 'paymentStatus'
      | 'paidAmount'
      | 'paymentUpdatedAt'
      | 'paymentUpdatedBy'
      | 'isDebt'
      | 'debtAmount'
      | 'debtNote'
      | 'debtMarkedAt'
      | 'debtSettled'
      | 'debtSettledAt'
    >
  >
): Promise<boolean> {
  try {
    const orderRef = doc(db, 'group_orders', orderId);
    await setDoc(orderRef, cleanData(patch), { merge: true });
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] saveGroupOrderPaymentStatus ogohlantirish (${orderId}):`, err.message);
    return false;
  }
}

/**
 * Oxirgi 7 kunlik Lavka guruhlari ovqat tarixi (bir taomni haftada 2-3 marta takror bermaslik nazorati)
 */
export async function loadLavkaWeeklyHistoryFromFirestore(
  inMemoryOrders: GroupOrder[] = [],
  referenceDateKey: string = getTashkentDateKey(),
  days: number = 7
): Promise<LavkaWeeklyDishRecord[]> {
  const mergedMap = new Map<string, GroupOrder>();
  try {
    const q = query(
      collection(db, 'group_orders'),
      where('channel', '==', 'lavka'),
      limit(300)
    );
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const ord = d.data() as GroupOrder;
      if (ord && ord.id) {
        mergedMap.set(ord.id, ord);
      }
    });
  } catch (err: any) {
    console.warn('[Firestore] loadLavkaWeeklyHistory ogohlantirish:', err.message);
  }

  for (const ord of inMemoryOrders) {
    if (ord && ord.id && ord.channel === 'lavka') {
      mergedMap.set(ord.id, ord);
    }
  }

  return aggregateLavkaWeeklyHistory(Array.from(mergedMap.values()), referenceDateKey, days);
}

/**
 * Telegram sotuv / buyurtmadan kelgan moliyaviy tushumni `cash_transactions` ga saqlash
 */
export async function saveBotCashTransactionToFirestore(tx: CashTransaction): Promise<boolean> {
  try {
    const txRef = doc(db, 'cash_transactions', tx.id);
    await setDoc(txRef, cleanData(tx), { merge: true });
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] saveBotCashTransaction ogohlantirish (${tx.id}):`, err.message);
    return false;
  }
}

export async function deleteBotCashTransactionFromFirestore(txId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'cash_transactions', txId));
    return true;
  } catch (err: any) {
    console.warn(`[Firestore] deleteBotCashTransaction ogohlantirish (${txId}):`, err.message);
    return false;
  }
}

/**
 * Telegram guruh -> Filial bog'lanish xaritasini (`bot_settings/branch_chats`) yuklash
 */
export async function loadBranchChatMapFromFirestore(): Promise<Record<string, 'osiyo' | 'ishonch'>> {
  try {
    const ref = doc(db, 'bot_settings', 'branch_chats');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      if (data && typeof data.chats === 'object' && data.chats !== null) {
        return data.chats as Record<string, 'osiyo' | 'ishonch'>;
      }
    }
    return {};
  } catch (err: any) {
    console.warn('[Firestore] loadBranchChatMap ogohlantirish:', err.message);
    return {};
  }
}

/**
 * Telegram guruh -> Filial bog'lanish xaritasini (`bot_settings/branch_chats`) saqlash
 */
export async function saveBranchChatMapToFirestore(
  chats: Record<string, 'osiyo' | 'ishonch'>
): Promise<boolean> {
  try {
    const ref = doc(db, 'bot_settings', 'branch_chats');
    await setDoc(
      ref,
      cleanData({
        id: 'branch_chats',
        chats,
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err: any) {
    console.warn('[Firestore] saveBranchChatMap ogohlantirish:', err.message);
    return false;
  }
}

/**
 * Telegram polling cursor (lastUpdateId + processed message keys) so restarts NEVER replay old orders
 */
export async function loadTelegramPollingStateFromFirestore(): Promise<{
  lastUpdateId: number;
  processedKeys: string[];
}> {
  try {
    const ref = doc(db, 'bot_settings', 'polling_state');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        lastUpdateId: typeof data.lastUpdateId === 'number' ? data.lastUpdateId : 0,
        processedKeys: Array.isArray(data.processedKeys) ? data.processedKeys : [],
      };
    }
    return { lastUpdateId: 0, processedKeys: [] };
  } catch (err: any) {
    console.warn('[Firestore] loadTelegramPollingState ogohlantirish:', err.message);
    return { lastUpdateId: 0, processedKeys: [] };
  }
}

export async function saveTelegramPollingStateToFirestore(
  lastUpdateId: number,
  processedKeys: string[]
): Promise<boolean> {
  try {
    const ref = doc(db, 'bot_settings', 'polling_state');
    await setDoc(
      ref,
      cleanData({
        id: 'polling_state',
        lastUpdateId,
        processedKeys: processedKeys.slice(-300),
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err: any) {
    console.warn('[Firestore] saveTelegramPollingState ogohlantirish:', err.message);
    return false;
  }
}

export interface PendingTomorrowMenuRecord {
  id: 'pending_tomorrow_menu';
  targetDateKey: string;
  sourceDateKey: string;
  menuResult: ParsedDailyMenuResult;
  foodsSnapshot: FoodCalculatorItem[];
  consumed: boolean;
  updated_at: string;
}

export async function savePendingTomorrowMenuToFirestore(record: PendingTomorrowMenuRecord): Promise<boolean> {
  try {
    await setDoc(doc(db, 'bot_settings', 'pending_tomorrow_menu'), cleanData(record), { merge: true });
    return true;
  } catch (err: any) {
    console.warn('[Firestore] savePendingTomorrowMenu ogohlantirish:', err.message);
    return false;
  }
}

export async function loadPendingTomorrowMenuFromFirestore(): Promise<PendingTomorrowMenuRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'bot_settings', 'pending_tomorrow_menu'));
    if (snap.exists()) {
      return snap.data() as PendingTomorrowMenuRecord;
    }
    return null;
  } catch (err: any) {
    console.warn('[Firestore] loadPendingTomorrowMenu ogohlantirish:', err.message);
    return null;
  }
}

export async function clearPendingTomorrowMenuFromFirestore(): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'bot_settings', 'pending_tomorrow_menu'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Barcha demo va eski kolleksiyalarni Firestore'dan tozalash (0 ga tushirish)
 */
export async function clearAllFirestoreCollections(): Promise<{ deletedCount: number }> {
  const collectionsToClear = [
    'orders',
    'group_orders',
    'dishes',
    'recipes',
    'inventory_items',
    'cash_transactions',
    'daily_production_plans',
    'daily_bom_reports',
    'production_forecasts',
    'purchase_plans',
    'financial_categories',
    'inventory_categories',
    'kitchen_usage_reports',
  ];

  let deletedCount = 0;

  await Promise.all(
    collectionsToClear.map(async (colName) => {
      try {
        const snap = await getDocs(collection(db, colName));
        if (snap.empty) return;
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(db);
          const chunk = snap.docs.slice(i, i + 400);
          for (const d of chunk) {
            batch.delete(doc(db, colName, d.id));
          }
          await batch.commit();
          deletedCount += chunk.length;
        }
      } catch (err: any) {
        console.warn(`[Firestore] ${colName} tozalashda ogohlantirish:`, err.message);
      }
    })
  );

  await clearPendingTomorrowMenuFromFirestore();

  try {
    const nowMs = Date.now();
    await setDoc(
      doc(db, 'bot_settings', 'audit_reset'),
      cleanData({
        id: 'audit_reset',
        cleared_at_ms: nowMs,
        cleared_before: getTashkentDateTimeDisplay(new Date(nowMs)),
      }),
      { merge: true }
    );
  } catch (err: any) {
    console.warn('[Firestore] audit_reset marker saqlashda ogohlantirish:', err.message);
  }

  return { deletedCount };
}

export async function loadAllowedTelegramConfigFromFirestore(): Promise<TelegramAccessConfig> {
  const fallback: TelegramAccessConfig = {
    id: 'allowed_users',
    restrictAccess: false,
    ownerIds: [],
    users: [],
    updated_at: new Date().toISOString(),
  };
  try {
    const snap = await getDoc(doc(db, 'bot_settings', 'allowed_users'));
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: 'allowed_users',
        restrictAccess: Boolean(data.restrictAccess),
        ownerIds: Array.isArray(data.ownerIds) ? data.ownerIds.map(String) : [],
        users: Array.isArray(data.users) ? data.users : [],
        updated_at: data.updated_at || new Date().toISOString(),
      };
    }
    return fallback;
  } catch (err: any) {
    console.warn('[Firestore] loadAllowedTelegramConfig ogohlantirish:', err.message);
    return fallback;
  }
}

export async function saveAllowedTelegramConfigToFirestore(cfg: TelegramAccessConfig): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'bot_settings', 'allowed_users'),
      cleanData({
        ...cfg,
        id: 'allowed_users',
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err: any) {
    console.warn('[Firestore] saveAllowedTelegramConfig ogohlantirish:', err.message);
    return false;
  }
}

export async function loadPublicAppUrlFromFirestore(): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'bot_settings', 'public_url'));
    if (snap.exists()) {
      const u = snap.data()?.url;
      if (typeof u === 'string' && u.startsWith('http')) return u;
    }
    return null;
  } catch {
    return null;
  }
}

export async function savePublicAppUrlToFirestore(url: string): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'bot_settings', 'public_url'),
      cleanData({
        id: 'public_url',
        url,
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function loadInventoryItemsFromFirestore(): Promise<InventoryItem[]> {
  try {
    const snap = await getDocs(collection(db, 'inventory_items'));
    const list: InventoryItem[] = [];
    snap.forEach((d) => list.push(d.data() as InventoryItem));
    return list;
  } catch {
    return [];
  }
}

// Oshpazning bugungi/so'nggi sarf hisobotlarini serverga yuklash (AI eslatma nazorati uchun)
export async function loadKitchenUsageReportsFromFirestore(): Promise<KitchenUsageReport[]> {
  try {
    const snap = await getDocs(collection(db, 'kitchen_usage_reports'));
    const list: KitchenUsageReport[] = [];
    snap.forEach((d) => list.push(d.data() as KitchenUsageReport));
    return list;
  } catch {
    return [];
  }
}

// AI proaktiv eslatmalari kun davomida qayta-qayta spam bo'lmasligi uchun yuborilgan kalitlarni yuklash
export async function loadReminderSentKeysFromFirestore(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'bot_settings', 'ai_reminders'));
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.sentKeys)) {
        return data.sentKeys.map(String);
      }
    }
    return [];
  } catch {
    return [];
  }
}

export async function saveReminderSentKeysToFirestore(sentKeys: string[]): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'bot_settings', 'ai_reminders'),
      cleanData({
        id: 'ai_reminders',
        sentKeys: sentKeys.slice(-200),
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function seedDemoBundleToFirestore(bundle: DemoSeedBundle): Promise<boolean> {
  try {
    const writes: Promise<any>[] = [];

    for (const item of bundle.inventory) {
      writes.push(setDoc(doc(db, 'inventory_items', item.id), cleanData(item), { merge: true }));
    }
    for (const dish of bundle.dishes) {
      writes.push(setDoc(doc(db, 'dishes', dish.id), cleanData(dish), { merge: true }));
    }
    for (const recipe of Object.values(bundle.recipes)) {
      writes.push(setDoc(doc(db, 'recipes', recipe.id), cleanData(recipe), { merge: true }));
    }
    for (const ord of bundle.orders) {
      writes.push(setDoc(doc(db, 'orders', ord.id), cleanData(ord), { merge: true }));
    }
    for (const gOrd of bundle.groupOrders) {
      writes.push(setDoc(doc(db, 'group_orders', gOrd.id), cleanData(gOrd), { merge: true }));
    }
    for (const tx of bundle.transactions) {
      writes.push(setDoc(doc(db, 'cash_transactions', tx.id), cleanData(tx), { merge: true }));
    }
    writes.push(
      setDoc(doc(db, 'production_forecasts', bundle.forecast.id), cleanData(bundle.forecast), { merge: true })
    );
    writes.push(
      setDoc(doc(db, 'purchase_plans', bundle.purchasePlan.id), cleanData(bundle.purchasePlan), { merge: true })
    );
    for (const log of bundle.auditLogs) {
      writes.push(setDoc(doc(db, 'audit_logs', log.id), cleanData(log)));
    }

    await Promise.all(writes);
    return true;
  } catch (err: any) {
    console.warn('[Firestore] seedDemoBundle ogohlantirish:', err.message);
    return false;
  }
}

