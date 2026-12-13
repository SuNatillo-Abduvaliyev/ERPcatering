import React, { useState, useEffect } from 'react';
import {
  Calculator,
  RefreshCw,
  Sparkles,
  Truck,
  Shuffle,
  Store,
  Package,
  Check,
  Calendar,
  Edit3,
  UtensilsCrossed,
  Phone,
  Clock,
  ClipboardList,
  AlertCircle,
  Send,
  FileText,
  Bell,
  Building2,
  CheckCheck,
  CreditCard,
  History,
  Plus,
} from 'lucide-react';
import {
  FoodCalculatorItem,
  LavkaGroupOrder,
  GroupOrder,
  LavkaWeeklyDishRecord,
  OrderPaymentStatus,
} from '../../types';
import {
  calculateTotalCooked,
  calculateDispatchedOrSold,
  calculateMainKitchenRemainingStock,
  calculateSetRemainingBalance,
  calculateBitaliRemainingBalance,
} from '../../utils/foodCalculatorMath';
import {
  resolveGroupOrderPaymentStatus,
  resolveGroupOrderEffectiveAmount,
} from '../../utils/calculator';
import { ParsedDailyMenuResult } from '../../utils/menuParser';
import { getTashkentDateKey } from '../../utils/tashkentTime';
import {
  GroupOrderEditModal,
  GroupOrderEditSavePayload,
} from '../modals/GroupOrderEditModal';

interface TelegramMiniAppProps {
  onBackToDashboard?: () => void;
  isStandalone?: boolean;
}

type AdminTab = 'kollektiv' | 'orders' | 'channels' | 'sales' | 'debts';

const SAMPLE_KOLLEKTIV_MENU_TEXT = `Setli
Котлет 55
Куриный казан кебаб 70
Манти 180
Макарон 60

Suyiq 50

Bittali
Котлет 50
Куриный казан кебаб 30
Манти 200
Макарон 25

Itogo
Котлет 105
Куриный казан кебаб 100
Манти 380
Макарон 85

Suyiq 50`;

export const TelegramMiniAppView: React.FC<TelegramMiniAppProps> = ({
  onBackToDashboard,
  isStandalone = false,
}) => {
  const todayStr = getTashkentDateKey();
  const [tgUser, setTgUser] = useState<{ id?: number; username?: string; first_name?: string } | null>(null);
  const [tgAccessDenied, setTgAccessDenied] = useState<boolean>(false);

  // Admin Navigation Tabs: 5 tabs (Menyu, Zakaz, Lavka, Qoldiq, Qarzlar)
  const [currentTab, setCurrentTab] = useState<AdminTab>('kollektiv');

  // Food Calculator State
  const [dateKey, setDateKey] = useState<string>(todayStr);
  const [isHistorical, setIsHistorical] = useState<boolean>(false);
  const [foods, setFoods] = useState<FoodCalculatorItem[]>([]);
  const [groupOrders, setGroupOrders] = useState<GroupOrder[]>([]);
  const [lavkaGroups, setLavkaGroups] = useState<LavkaGroupOrder[]>([]);
  const [lavkaWeeklyHistory, setLavkaWeeklyHistory] = useState<LavkaWeeklyDishRecord[]>([]);
  const [lastKollektivMenu, setLastKollektivMenu] = useState<ParsedDailyMenuResult | null>(null);

  // UI State
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'warn' | 'info' } | null>(null);

  // Filters
  const [foodTypeFilter, setFoodTypeFilter] = useState<'all' | 'set' | 'bitali' | 'bitali_only'>('all');
  const [zakazBranchView, setZakazBranchView] = useState<'all' | 'osiyo' | 'ishonch'>('all');
  const [debtFilter, setDebtFilter] = useState<'all' | 'pending' | 'debt' | 'paid_cash' | 'paid_card'>('all');
  const [debtNotesDraft, setDebtNotesDraft] = useState<Record<string, string>>({});
  const [paymentAmountsDraft, setPaymentAmountsDraft] = useState<Record<string, number>>({});
  const [paymentUsernamesDraft, setPaymentUsernamesDraft] = useState<Record<string, string>>({});

  // Kollektiv Menu Tab State
  const [showMenuInputBox, setShowMenuInputBox] = useState(false);
  const [rawMenuInput, setRawMenuInput] = useState<string>('');
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderPreviewText, setReminderPreviewText] = useState<string>('');

  // Modals
  // 1. Peresipka Modal
  const [peresipkaModalFood, setPeresipkaModalFood] = useState<FoodCalculatorItem | null>(null);
  const [peresipkaCountInput, setPeresipkaCountInput] = useState<number>(10);

  // 2. Branch Transfer Modal
  const [branchModalFood, setBranchModalFood] = useState<FoodCalculatorItem | null>(null);
  const [branchSelected, setBranchSelected] = useState<'ishonch' | 'mahalla' | 'lavka'>('ishonch');
  const [branchQuantity, setBranchQuantity] = useState<number>(20);
  const [branchAction, setBranchAction] = useState<'dispatch' | 'return'>('dispatch');

  // 3. Plan & Oshiqcha Edit Modal
  const [editPlanFood, setEditPlanFood] = useState<FoodCalculatorItem | null>(null);
  const [editSetPlanned, setEditSetPlanned] = useState<number>(0);
  const [editSinglePlanned, setEditSinglePlanned] = useState<number>(0);
  const [editSetExcess, setEditSetExcess] = useState<number>(0);
  const [editSingleExcess, setEditSingleExcess] = useState<number>(0);

  // 4. Manual Group Order Edit & Delete Modal
  const [editingGroupOrder, setEditingGroupOrder] = useState<GroupOrder | null>(null);

  // Setup Telegram WebApp SDK + zero-email Telegram user verification
  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).Telegram?.WebApp) {
      const tg = (window as any).Telegram.WebApp;
      tg.ready();
      tg.expand();
      tg.enableClosingConfirmation?.();
      const userObj = tg.initDataUnsafe?.user;
      if (userObj && isStandalone) {
        setTgUser(userObj);
        fetch('/api/food-calculator/verify-tg-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            telegramId: userObj.id,
            username: userObj.username,
            firstName: userObj.first_name,
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res && res.allowed === false) {
              setTgAccessDenied(true);
            } else {
              setTgAccessDenied(false);
            }
          })
          .catch(() => {
            // Never lock out user on transient network failure
          });
      }
    }
  }, [isStandalone]);

  const triggerHaptic = (type: 'light' | 'medium' | 'success' | 'warning' = 'light') => {
    if (typeof window !== 'undefined' && (window as any).Telegram?.WebApp?.HapticFeedback) {
      const haptic = (window as any).Telegram.WebApp.HapticFeedback;
      if (type === 'success' || type === 'warning') {
        haptic.notificationOccurred(type);
      } else {
        haptic.impactOccurred(type);
      }
    }
  };

  const showToast = (text: string, type: 'success' | 'warn' | 'info' = 'success') => {
    setFeedbackMsg({ text, type });
    triggerHaptic(type === 'warn' ? 'warning' : 'success');
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Fetch live or historical state from backend (with no-store + cache buster for Telegram WebView)
  const fetchState = async (targetDate: string = dateKey) => {
    try {
      const res = await fetch(
        `/api/food-calculator/state?date=${encodeURIComponent(targetDate)}&_ts=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFoods(data.foods || []);
          setGroupOrders(data.group_orders || []);
          setLavkaGroups(data.lavka_groups || []);
          setLavkaWeeklyHistory(data.lavka_weekly_history || []);
          setLastKollektivMenu(data.last_kollektiv_menu || null);
          setIsHistorical(Boolean(data.isHistorical));
        }
      }
    } catch (e) {
      console.warn('Failed to fetch food calculator state:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchState(dateKey);
    if (dateKey !== todayStr) {
      // Historical date does not need fast 3.5s polling
      return;
    }
    const interval = setInterval(() => fetchState(getTashkentDateKey()), 3500);
    return () => clearInterval(interval);
  }, [dateKey]);

  // 1. SAVE KOLLEKTIV MENU FROM RAW TEXT (ADMIN OR 20:00 INPUT)
  const handleSaveKollektivMenu = async () => {
    if (!rawMenuInput.trim()) {
      showToast('Iltimos, Kollektiv menyu matnini kiriting!', 'warn');
      return;
    }

    setIsUpdating(true);
    triggerHaptic('medium');
    try {
      const res = await fetch('/api/food-calculator/kollektiv-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: rawMenuInput }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFoods(data.foods);
        setLastKollektivMenu(data.menuResult);
        setShowMenuInputBox(false);
        setRawMenuInput('');
        showToast('✅ Kollektiv menyusi qabul qilindi va bazaga kiritildi!');
      } else {
        showToast(data.error || 'Menyuni tahlil qilib bo‘lmadi', 'warn');
      }
    } catch (e: any) {
      showToast(e.message || 'Xatolik yuz berdi', 'warn');
    } finally {
      setIsUpdating(false);
    }
  };

  // 2. TRIGGER 20:00 EVENING REMINDER
  const handleTriggerEveningReminder = async () => {
    setIsUpdating(true);
    triggerHaptic('medium');
    try {
      const res = await fetch('/api/food-calculator/trigger-evening-reminder', {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReminderPreviewText(data.reminderText);
        setReminderModalOpen(true);
        showToast('⏰ Soat 20:00 eslatmasi tayyorlandi!');
      }
    } catch (e: any) {
      showToast('Eslatma xatoligi: ' + e.message, 'warn');
    } finally {
      setIsUpdating(false);
    }
  };

  // 3. DIRECT SALE ACTION (OSIYO CATERING)
  const handleSale = async (foodId: string, containerType: 'set' | 'single', quantity: number) => {
    if (isHistorical) {
      showToast('Tarixiy sanani faqat ko‘rish mumkin. Bugungi sanaga qayting.', 'warn');
      return;
    }
    const food = foods.find((f) => f.id === foodId);
    if (!food || isUpdating) return;

    if (containerType === 'single') {
      const bitaliBalance = calculateBitaliRemainingBalance(food);
      if (bitaliBalance < quantity) {
        const needed = quantity - bitaliBalance;
        if (!food.is_bitali_only && food.set_planned_count > 0) {
          const setBalance = calculateSetRemainingBalance(food);
          if (setBalance >= needed) {
            setPeresipkaModalFood(food);
            setPeresipkaCountInput(needed);
            return;
          } else {
            showToast(`Bitali yetarli emas va Set qoldig'i ham yetmaydi!`, 'warn');
            return;
          }
        } else {
          showToast(`"${food.food_name}" faqat bitali taom. Qoldiq yetarli emas!`, 'warn');
          return;
        }
      }
    } else {
      const setBalance = calculateSetRemainingBalance(food);
      if (setBalance < quantity) {
        showToast(`Yetarli Setli taom mavjud emas (Mavjud: ${setBalance} ta)!`, 'warn');
        return;
      }
    }

    setIsUpdating(true);
    triggerHaptic('medium');
    try {
      const res = await fetch('/api/food-calculator/sell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ foodId, containerType, quantity }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFoods(data.foods);
          showToast(`✅ ${food.food_name} (${containerType.toUpperCase()}): +${quantity} ta sotildi!`);
        }
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsUpdating(false);
    }
  };

  // 4. EXECUTE PERESIPKA (Set ➔ Bitali Auto-Conversion)
  const handleConfirmPeresipka = async () => {
    if (!peresipkaModalFood || peresipkaCountInput <= 0) return;
    setIsUpdating(true);
    triggerHaptic('success');
    try {
      const res = await fetch('/api/food-calculator/peresipka', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ foodId: peresipkaModalFood.id, quantity: peresipkaCountInput }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFoods(data.foods);
          showToast(`🔄 ${peresipkaModalFood.food_name}: ${peresipkaCountInput} ta Set ➔ Bitaliga peresipka qilindi!`);
          setPeresipkaModalFood(null);
        } else {
          showToast(data.error || 'Peresipka bajarilmadi', 'warn');
        }
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsUpdating(false);
    }
  };

  // 5. BRANCH TRANSFER & RETURN
  const handleConfirmBranchTransfer = async () => {
    if (!branchModalFood || branchQuantity <= 0) return;
    setIsUpdating(true);
    const qty = branchAction === 'dispatch' ? branchQuantity : -branchQuantity;
    try {
      const res = await fetch('/api/food-calculator/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foodId: branchModalFood.id,
          branch: branchSelected,
          quantity: qty,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFoods(data.foods);
          showToast(data.message || 'Filial amaliyoti bajarildi!');
          setBranchModalFood(null);
        } else {
          showToast(data.message || 'Xatolik yuz berdi', 'warn');
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  // 6. PLAN & OSHIQCHA EDIT ACTION
  const handleOpenPlanEdit = (food: FoodCalculatorItem) => {
    if (isHistorical) {
      showToast('Tarixiy sanani tahrirlab bo‘lmaydi.', 'warn');
      return;
    }
    setEditPlanFood(food);
    setEditSetPlanned(food.set_planned_count || 0);
    setEditSinglePlanned(food.single_planned_count || 0);
    setEditSetExcess(food.set_excess_count || 0);
    setEditSingleExcess(food.single_excess_count || 0);
  };

  const handleSavePlan = async () => {
    if (!editPlanFood) return;
    setIsUpdating(true);
    try {
      const res = await fetch('/api/food-calculator/update-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foodId: editPlanFood.id,
          set_planned_count: editSetPlanned,
          single_planned_count: editSinglePlanned,
          set_excess_count: editSetExcess,
          single_excess_count: editSingleExcess,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFoods(data.foods);
          showToast(`✅ "${editPlanFood.food_name}" reja va oshiqcha soni yangilandi!`);
          setEditPlanFood(null);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  // 7. UPDATE PAYMENT STATUS (Naqt / Karta / Qarz / Kutilmoqda) FOR AN ORDER
  const handleUpdatePaymentStatus = async (order: GroupOrder, nextStatus: OrderPaymentStatus) => {
    if (isHistorical || isUpdating) return;
    const draftNote = debtNotesDraft[order.id] ?? order.debtNote ?? '';
    const draftAmount =
      paymentAmountsDraft[order.id] !== undefined
        ? Math.max(0, Number(paymentAmountsDraft[order.id]) || 0)
        : resolveGroupOrderEffectiveAmount(order);
    const draftUsername = (paymentUsernamesDraft[order.id] ?? order.clientUsername ?? '').trim();

    setIsUpdating(true);
    triggerHaptic('medium');
    try {
      const res = await fetch('/api/food-calculator/update-order-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          paymentStatus: nextStatus,
          amount: draftAmount,
          note: draftNote,
          clientUsername: draftUsername || undefined,
          updatedBy: tgUser?.username ? `@${tgUser.username}` : tgUser?.first_name || 'Admin',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setGroupOrders(data.group_orders || []);
        const statusLabel =
          nextStatus === 'paid_cash'
            ? '💵 Naqt pul qabul qilindi'
            : nextStatus === 'paid_card'
            ? '💳 Karta orqali to‘landi'
            : nextStatus === 'debt'
            ? '🔴 Qarzga yozildi'
            : '⏳ Kutilmoqda holatiga o‘tkazildi';
        showToast(
          `${order.orderNumber}: ${statusLabel} (${draftAmount.toLocaleString('uz-UZ')} so‘m)`,
          nextStatus === 'debt' ? 'info' : 'success'
        );
      } else {
        showToast(data.error || 'To‘lov holatini saqlab bo‘lmadi', 'warn');
      }
    } catch (e: any) {
      showToast(e.message || 'Xatolik yuz berdi', 'warn');
    } finally {
      setIsUpdating(false);
    }
  };

  // 8. MANUAL ORDER EDIT & ERRONEOUS ORDER DELETE (with full stock & Peresipka recalculation)
  const handleSaveGroupOrderCorrection = async (payload: GroupOrderEditSavePayload) => {
    if (isHistorical || isUpdating) return;
    setIsUpdating(true);
    triggerHaptic('medium');
    try {
      const editedBy = tgUser?.username
        ? `@${tgUser.username}`
        : tgUser?.first_name || 'Admin (Mini App)';
      const res = await fetch('/api/food-calculator/edit-group-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, editedBy }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.foods)) setFoods(data.foods);
        if (Array.isArray(data.group_orders)) setGroupOrders(data.group_orders);
        setPaymentAmountsDraft((prev) => {
          if (!(payload.orderId in prev)) return prev;
          const next = { ...prev };
          delete next[payload.orderId];
          return next;
        });
        setEditingGroupOrder(null);
        const peresipkaCount = Array.isArray(data.peresipkaAlerts) ? data.peresipkaAlerts.length : 0;
        showToast(
          `✅ ${data.order?.orderNumber || 'Zakaz'} tuzatildi va qoldiqlar qayta hisoblandi!${
            peresipkaCount > 0 ? ' (Peresipka yangilandi)' : ''
          }`
        );
      } else {
        showToast(data.error || 'Zakazni saqlab bo‘lmadi', 'warn');
      }
    } catch (e: any) {
      showToast(e.message || 'Tahrirlashda xatolik yuz berdi', 'warn');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteGroupOrder = async (orderId: string) => {
    if (isHistorical || isUpdating) return;
    setIsUpdating(true);
    triggerHaptic('warning');
    try {
      const res = await fetch('/api/food-calculator/delete-group-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, mode: 'delete' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.foods)) setFoods(data.foods);
        if (Array.isArray(data.group_orders)) setGroupOrders(data.group_orders);
        setEditingGroupOrder(null);
        showToast('🗑 Xato zakaz o‘chirildi va barcha taomlar qoldiqqa qaytarildi.', 'info');
      } else {
        showToast(data.error || 'Zakazni o‘chirib bo‘lmadi', 'warn');
      }
    } catch (e: any) {
      showToast(e.message || 'O‘chirishda xatolik yuz berdi', 'warn');
    } finally {
      setIsUpdating(false);
    }
  };

  // Overall zero-sum calculations across all foods
  const overallTotalCooked = foods.reduce((sum, f) => sum + calculateTotalCooked(f), 0);
  const overallDispatched = foods.reduce((sum, f) => sum + calculateDispatchedOrSold(f), 0);
  const overallRemaining = foods.reduce((sum, f) => sum + calculateMainKitchenRemainingStock(f), 0);
  const overallPeresipka = foods.reduce((sum, f) => sum + (f.replate_needed || 0) + (f.replate_to_set || 0), 0);

  // Active non-cancelled group orders split cleanly by branch (zero company P&L exposure in Mini App!)
  const activeGroupOrders = groupOrders.filter((o) => o.status !== 'cancelled');
  const osiyoOrders = activeGroupOrders.filter((o) => (o.branch || 'osiyo') === 'osiyo');
  const ishonchOrders = activeGroupOrders.filter((o) => o.branch === 'ishonch');

  const osiyoSoldPortionsTotal = osiyoOrders.reduce((s, o) => s + (o.totalQuantity || 0), 0);
  const ishonchSoldPortionsTotal = ishonchOrders.reduce((s, o) => s + (o.totalQuantity || 0), 0);

  const paymentStatusCounts = activeGroupOrders.reduce(
    (acc, o) => {
      const st = resolveGroupOrderPaymentStatus(o);
      acc[st] += 1;
      return acc;
    },
    { paid_cash: 0, paid_card: 0, debt: 0, pending: 0 } as Record<OrderPaymentStatus, number>
  );
  const activeDebtOrdersCount = paymentStatusCounts.debt;
  const unresolvedPaymentOrdersCount = paymentStatusCounts.debt + paymentStatusCounts.pending;

  // Per-dish sold count separated between Osiyo and Ishonchli Taom
  const branchDishSoldMap = (() => {
    const map = new Map<string, { osiyo: number; ishonch: number }>();
    for (const o of activeGroupOrders) {
      const br = o.branch === 'ishonch' ? 'ishonch' : 'osiyo';
      for (const it of o.items) {
        const key = it.foodId || it.foodName.toLowerCase();
        const cur = map.get(key) || { osiyo: 0, ishonch: 0 };
        if (br === 'ishonch') cur.ishonch += it.quantity;
        else cur.osiyo += it.quantity;
        map.set(key, cur);
      }
    }
    return map;
  })();

  // Aggregated Lavka Guruhlari stats
  const activeLavkaOrders = activeGroupOrders.filter((o) => o.channel === 'lavka');
  const lavkaGroupsAgg = (() => {
    const map = new Map<
      string,
      {
        title: string;
        totalPortions: number;
        orderCount: number;
        dishes: Map<string, { foodName: string; quantity: number }>;
        orders: GroupOrder[];
      }
    >();
    const allDishes = new Map<string, { foodName: string; quantity: number }>();

    for (const o of activeLavkaOrders) {
      const title = (o.groupTitle || 'Lavka Guruhi').trim();
      const key = title.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          title,
          totalPortions: 0,
          orderCount: 0,
          dishes: new Map(),
          orders: [],
        });
      }
      const g = map.get(key)!;
      g.orderCount += 1;
      g.totalPortions += o.totalQuantity || 0;
      g.orders.push(o);

      for (const it of o.items) {
        const dKey = it.foodId || it.foodName;
        const prevGroupDish = g.dishes.get(dKey);
        if (prevGroupDish) {
          prevGroupDish.quantity += it.quantity;
        } else {
          g.dishes.set(dKey, { foodName: it.foodName, quantity: it.quantity });
        }

        const prevAllDish = allDishes.get(dKey);
        if (prevAllDish) {
          prevAllDish.quantity += it.quantity;
        } else {
          allDishes.set(dKey, { foodName: it.foodName, quantity: it.quantity });
        }
      }
    }

    for (const f of foods) {
      const manualTotal = f.lavka_given_count || 0;
      const fromOrders = allDishes.get(f.id)?.quantity || 0;
      if (manualTotal > fromOrders) {
        const diff = manualTotal - fromOrders;
        allDishes.set(f.id, { foodName: f.food_name, quantity: manualTotal });
        const manualKey = '__manual_lavka__';
        if (!map.has(manualKey)) {
          map.set(manualKey, {
            title: 'Qo‘lda berilgan (Lavka)',
            totalPortions: 0,
            orderCount: 0,
            dishes: new Map(),
            orders: [],
          });
        }
        const mg = map.get(manualKey)!;
        mg.totalPortions += diff;
        mg.dishes.set(f.id, { foodName: f.food_name, quantity: diff });
      }
    }

    const groups = Array.from(map.values()).sort((a, b) => b.totalPortions - a.totalPortions);
    const dishTotals = Array.from(allDishes.values()).sort((a, b) => b.quantity - a.quantity);
    const totalPortions = dishTotals.reduce((s, d) => s + d.quantity, 0);
    return { groups, dishTotals, totalPortions };
  })();

  // Aggregated Mahalla Catering stats (including exact edit timestamps!)
  const activeMahallaOrders = activeGroupOrders.filter((o) => o.channel === 'mahalla');
  const mahallaAgg = (() => {
    const dishMap = new Map<string, { foodName: string; quantity: number }>();
    let totalEdits = 0;

    for (const o of activeMahallaOrders) {
      totalEdits += o.editCount || 0;
      for (const it of o.items) {
        const dKey = it.foodId || it.foodName;
        const prev = dishMap.get(dKey);
        if (prev) {
          prev.quantity += it.quantity;
        } else {
          dishMap.set(dKey, { foodName: it.foodName, quantity: it.quantity });
        }
      }
    }

    for (const f of foods) {
      const manualTotal = f.mahalla_given_count || 0;
      const fromOrders = dishMap.get(f.id)?.quantity || 0;
      if (manualTotal > fromOrders) {
        dishMap.set(f.id, { foodName: f.food_name, quantity: manualTotal });
      }
    }

    const dishTotals = Array.from(dishMap.values()).sort((a, b) => b.quantity - a.quantity);
    const totalPortions = dishTotals.reduce((s, d) => s + d.quantity, 0);
    return {
      orders: activeMahallaOrders,
      dishTotals,
      totalPortions,
      totalEdits,
    };
  })();

  const filteredFoods = foods.filter((f) => {
    if (foodTypeFilter === 'all') return true;
    if (foodTypeFilter === 'set') return !f.is_bitali_only && f.set_planned_count > 0;
    if (foodTypeFilter === 'bitali') return f.single_planned_count > 0;
    if (foodTypeFilter === 'bitali_only') return f.is_bitali_only;
    return true;
  });

  const filteredOsiyoDebtOrders = osiyoOrders.filter(
    (o) => debtFilter === 'all' || resolveGroupOrderPaymentStatus(o) === debtFilter
  );
  const filteredIshonchDebtOrders = ishonchOrders.filter(
    (o) => debtFilter === 'all' || resolveGroupOrderPaymentStatus(o) === debtFilter
  );

  if (tgAccessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 max-w-lg mx-auto border-x border-slate-800 font-sans">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4 w-full shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <Calculator className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-white">Telegram Ruxsati Kerak</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Food Calculator yopiq rejimda. Kirish uchun email yoki parol talab qilinmaydi — faqat adminga o‘zingizning Telegram ID’ingizni bering.
            </p>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-amber-300 space-y-1">
            <div>ID: {tgUser?.id || 'Aniqlanmadi'}</div>
            {tgUser?.username && <div>Username: @{tgUser.username}</div>}
          </div>
          <p className="text-[11px] text-slate-400">
            Admin Telegram botda <span className="text-amber-300 font-mono font-bold">/ruxsat {tgUser?.username ? `@${tgUser.username}` : (tgUser?.id || '')}</span> buyrug‘ini yozsa, shu zahoti kirishingiz ochiladi.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col max-w-lg mx-auto shadow-2xl border-x border-slate-800 font-sans">
      {/* ========================================================================= */}
      {/* 1. TOP ADMIN HEADER */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-600 flex items-center justify-center text-slate-950 font-black shadow-md">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h1 className="font-bold text-xs tracking-tight text-white uppercase">Food Calculator</h1>
                <span className="text-[9px] font-black bg-amber-500 text-slate-950 px-1.5 py-0.5 rounded shadow-sm">
                  {tgUser?.first_name ? `👑 ${tgUser.first_name}` : '👑 ADMIN'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 flex items-center gap-1">
                <span>Osiyo & Ishonchli Taom</span>
                <span>•</span>
                <span className="font-mono text-slate-300">{dateKey}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              type="button"
              onClick={() => fetchState(dateKey)}
              disabled={loading || isUpdating}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 transition-all"
              aria-label="Yangilash"
              title="Yangilash"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            </button>
            {onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="text-[10px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-medium"
              >
                Dashboard
              </button>
            )}
          </div>
        </div>

        {/* 5 Core Admin Navigation Tabs */}
        <div className="grid grid-cols-5 gap-1 mt-2.5" role="tablist" aria-label="Admin bo‘limlari">
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'kollektiv'}
            onClick={() => {
              setCurrentTab('kollektiv');
              triggerHaptic('light');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center justify-center ${
              currentTab === 'kollektiv'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/50'
            }`}
          >
            <span>📋 Menyu</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'orders'}
            onClick={() => {
              setCurrentTab('orders');
              triggerHaptic('light');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center justify-center gap-0.5 ${
              currentTab === 'orders'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/50'
            }`}
          >
            <span>📦 Zakaz</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'channels'}
            onClick={() => {
              setCurrentTab('channels');
              triggerHaptic('light');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center justify-center gap-0.5 ${
              currentTab === 'channels'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/50'
            }`}
          >
            <span>🏪 Lavka</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'sales'}
            onClick={() => {
              setCurrentTab('sales');
              triggerHaptic('light');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center justify-center ${
              currentTab === 'sales'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/50'
            }`}
          >
            <span>⚡ Qoldiq</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'debts'}
            onClick={() => {
              setCurrentTab('debts');
              triggerHaptic('light');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center justify-center gap-0.5 ${
              currentTab === 'debts'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/50'
            }`}
          >
            <span>💳 Hisob</span>
            {unresolvedPaymentOrdersCount > 0 && (
              <span
                className={`text-[8px] font-black px-1 rounded-full ${
                  currentTab === 'debts'
                    ? 'bg-slate-950 text-amber-400'
                    : activeDebtOrdersCount > 0
                    ? 'bg-rose-500 text-white'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {unresolvedPaymentOrdersCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Quick feedback toast (viewport-anchored so visible at any scroll position) */}
      {feedbackMsg && (
        <div
          role="status"
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-2xl border px-4 py-3 text-xs flex items-center justify-between shadow-2xl backdrop-blur-md animate-fadeIn ${
            feedbackMsg.type === 'warn'
              ? 'bg-amber-950/95 text-amber-200 border-amber-500/50'
              : feedbackMsg.type === 'info'
              ? 'bg-blue-950/95 text-blue-200 border-blue-500/50'
              : 'bg-emerald-950/95 text-emerald-200 border-emerald-500/50'
          }`}
        >
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="font-medium">{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            aria-label="Xabarni yopish"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center font-bold ml-2 shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* AI Chain Compliance Strip for Admin (Non-financial!) */}
      {!isHistorical &&
        (!lastKollektivMenu ||
          (lastKollektivMenu.discrepancies?.length || 0) > 0 ||
          paymentStatusCounts.pending > 0) && (
          <div className="px-3 pt-2.5">
            <div className="bg-slate-900/95 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] space-y-1">
              {!lastKollektivMenu && (
                <div className="flex items-center justify-between text-amber-300">
                  <span>🤖 AI Eslatma: Bugungi Kollektiv menyusi kiritilmagan.</span>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('kollektiv')}
                    className="underline font-bold text-amber-200 ml-2 shrink-0"
                  >
                    Menyu
                  </button>
                </div>
              )}
              {lastKollektivMenu && (lastKollektivMenu.discrepancies?.length || 0) > 0 && (
                <div className="flex items-center justify-between text-rose-300">
                  <span>⚠️ Menyuda {lastKollektivMenu.discrepancies.length} ta Set+Bittali arifmetik farq bor!</span>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('kollektiv')}
                    className="underline font-bold text-rose-200 ml-2 shrink-0"
                  >
                    Tekshirish
                  </button>
                </div>
              )}
              {paymentStatusCounts.pending > 0 && (
                <div className="flex items-center justify-between text-sky-300">
                  <span>⏳ {paymentStatusCounts.pending} ta zakaz to‘lov holati belgilanmagan.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentTab('debts');
                      setDebtFilter('pending');
                    }}
                    className="underline font-bold text-sky-200 ml-2 shrink-0"
                  >
                    Hisobga o‘tish
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      {/* ========================================================================= */}
      {/* 2. ZERO-SUM MATHEMATICAL KPI BANNER (ALWAYS VISIBLE FOR ADMIN) */}
      {/* ========================================================================= */}
      <div className="p-3 pb-0">
        <section className="bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400 uppercase font-semibold text-[10px] tracking-wider flex items-center gap-1">
              <span>ZERO-SUM BALANS MODELI</span>
              {isHistorical && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[9px]">
                  📅 {dateKey} (Arxiv)
                </span>
              )}
            </span>
            {overallPeresipka > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold text-[10px] border border-purple-500/30 flex items-center gap-1">
                <Shuffle className="w-3 h-3" /> Peresipka: {overallPeresipka} ta
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
              <div className="text-[10px] text-slate-400">Jami Pishdi</div>
              <div className="text-base font-black text-white mt-0.5">{overallTotalCooked}</div>
              <div className="text-[9px] text-slate-500">Reja + Oshiqcha</div>
            </div>

            <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
              <div className="text-[10px] text-emerald-400">Sotildi / Berildi</div>
              <div className="text-base font-black text-emerald-400 mt-0.5">{overallDispatched}</div>
              <div className="text-[9px] text-slate-500">Zakaz + Filial</div>
            </div>

            <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800/80">
              <div className="text-[10px] text-amber-400">Oshxonada Qoldi</div>
              <div className="text-base font-black text-amber-400 mt-0.5">{overallRemaining}</div>
              <div className="text-[9px] text-slate-500">Pishdi - Chiqim</div>
            </div>
          </div>
        </section>
      </div>

      {/* ========================================================================= */}
      {/* 3. MAIN CONTENT ACCORDING TO ACTIVE TAB */}
      {/* ========================================================================= */}
      <main className="flex-1 p-3 space-y-3 pb-20">
        {/* ===================================================================== */}
        {/* TAB 1: 📋 MENYU (Calendar + Daily Dish Counts + Lavka Weekly History) */}
        {/* ===================================================================== */}
        {currentTab === 'kollektiv' && (
          <div className="space-y-3">
            {/* Header + Calendar Date Selector */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-amber-400" />
                    <span>Kollektiv Kunlik Menyusi</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Sana bo‘yicha kunlik menyu sonlari va Lavka haftalik nazorati.
                  </p>
                </div>
                {!isHistorical && (
                  <button
                    type="button"
                    onClick={() => setShowMenuInputBox(!showMenuInputBox)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-[11px] border border-amber-500/40 flex items-center gap-1 active:scale-95 transition-all shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{showMenuInputBox ? 'Yopish' : 'Menyu kiritish'}</span>
                  </button>
                )}
              </div>

              {/* Calendar Date Picker */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                <label htmlFor="menu-calendar-input" className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Kalendar (Sana):</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="menu-calendar-input"
                    type="date"
                    aria-label="Menyu sanasi"
                    value={dateKey}
                    max={todayStr}
                    onChange={(e) => {
                      if (e.target.value) setDateKey(e.target.value);
                    }}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-white [color-scheme:dark] focus:outline-none focus:border-amber-500"
                  />
                  {dateKey !== todayStr && (
                    <button
                      type="button"
                      onClick={() => setDateKey(todayStr)}
                      className="px-2 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-bold"
                    >
                      Bugun
                    </button>
                  )}
                </div>
              </div>

              {/* 20:00 Reminder Action Button (only on today) */}
              {!isHistorical && (
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs text-slate-300">
                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                    <span>20:00 Eslatmasi:</span>
                    <span className="text-[10px] text-slate-400 font-mono">Har kuni 20:00 da</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleTriggerEveningReminder}
                    disabled={isUpdating}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 hover:bg-amber-400 active:scale-95 transition-all"
                  >
                    <Send className="w-3 h-3" />
                    <span>Eslatmani yuborish</span>
                  </button>
                </div>
              )}

              {/* Collapsible Menu Intake Box */}
              {showMenuInputBox && !isHistorical && (
                <div className="bg-slate-950 p-3 rounded-xl border border-amber-500/30 space-y-2.5 animate-fadeIn">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-amber-300">Kollektiv guruhdan kelgan matn:</span>
                    <button
                      type="button"
                      onClick={() => setRawMenuInput(SAMPLE_KOLLEKTIV_MENU_TEXT)}
                      className="text-amber-400 hover:underline text-[10px] font-medium"
                    >
                      ✨ Namuna menyuni qo‘yish
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    value={rawMenuInput}
                    onChange={(e) => setRawMenuInput(e.target.value)}
                    placeholder="Setli&#10;Котлет 55&#10;...&#10;&#10;Bittali&#10;...&#10;&#10;Itogo&#10;..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRawMenuInput('')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium"
                    >
                      Tozalash
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveKollektivMenu}
                      disabled={isUpdating || !rawMenuInput.trim()}
                      className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all disabled:opacity-40"
                    >
                      <Check className="w-4 h-4" />
                      <span>Menyuni saqlash va rejalashtirish</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Suyuq Sho'rva Banner (Osiyo Catering Exclusive) */}
            <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/40 border border-amber-500/30 rounded-2xl p-3 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-base">
                  🍲
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Suyuq Sho‘rva (Qo‘shimcha)</span>
                    <span className="text-[9px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded">
                      Faqat Osiyo
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    So‘ragan mijozlarga qo‘shib beriladi (Ishonchli Taomga sotilmaydi)
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-base font-black text-amber-400">
                  {lastKollektivMenu?.soup_count ?? 0} dona
                </div>
                <div className="text-[9px] text-slate-400">Rejalashtirilgan</div>
              </div>
            </div>

            {/* Discrepancies Alert (Preserved intact!) */}
            {lastKollektivMenu && lastKollektivMenu.discrepancies.length > 0 && (
              <div className="bg-rose-950/80 border border-rose-500/40 rounded-2xl p-3 space-y-1.5">
                <div className="flex items-center space-x-2 text-rose-300 font-bold text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                  <span>Diqqat! Menyuda arifmetik farqlar aniqlandi:</span>
                </div>
                <ul className="text-[11px] text-rose-200/90 list-disc list-inside space-y-0.5">
                  {lastKollektivMenu.discrepancies.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Admin Daily Menu Dish List & Counts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs px-1 text-slate-400 font-semibold">
                <span>KUNLIK KIRITILGAN OVQATLAR RO‘YXATI VA SONI</span>
                <span>{foods.length} ta taom</span>
              </div>

              {foods.length === 0 ? (
                <div className="bg-slate-900/70 border border-dashed border-slate-700 rounded-2xl p-6 text-center space-y-1.5">
                  <div className="text-xs font-bold text-slate-200">
                    {dateKey} sanasi uchun Kollektiv menyusi topilmadi
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isHistorical
                      ? 'Ushbu sanada menyu saqlanmagan. Kalendardan boshqa sanani tanlang.'
                      : 'Tepadan "Menyu kiritish" tugmasi orqali yoki Telegram botga Kollektiv matnini tashlang.'}
                  </p>
                </div>
              ) : (
                foods.map((food) => {
                  const setP = food.set_planned_count || 0;
                  const singleP = food.single_planned_count || 0;
                  const excess = (food.set_excess_count || 0) + (food.single_excess_count || 0);
                  const totalCooked = calculateTotalCooked(food);

                  return (
                    <div
                      key={food.id}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-sm text-white">{food.food_name}</span>
                          {food.is_bitali_only ? (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                              Faqat Bitali
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/30 uppercase">
                              Set + Bitali
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-black text-emerald-400 font-mono">
                            Jami: {totalCooked} ta
                          </span>
                          {!isHistorical && (
                            <button
                              type="button"
                              onClick={() => handleOpenPlanEdit(food)}
                              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                              aria-label={`${food.food_name} rejasini tahrirlash`}
                              title="Rejani / Oshiqchani tahrirlash"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 bg-slate-950 p-2 rounded-xl border border-slate-850 text-center text-xs">
                        <div>
                          <div className="text-[10px] text-purple-300">Setli</div>
                          <div className="font-bold text-white mt-0.5">{setP}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-blue-300">Bittali</div>
                          <div className="font-bold text-white mt-0.5">{singleP}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-amber-300">Oshiqcha</div>
                          <div className="font-bold text-amber-300 mt-0.5">{excess > 0 ? `+${excess}` : 0}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-emerald-400">Itogo</div>
                          <div className="font-black text-emerald-400 mt-0.5">{totalCooked}</div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Lavka Branches 7-Day Dish History (Prevent repeating dish 2-3x/week per Lavka branch) */}
            <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                    <History className="w-4 h-4" />
                    <span>Lavka Guruhlari — 7 Kunlik Ovqat Tarixi</span>
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Qaysi Lavka filiali (Farxadskiy, Kadishva, Qatortol...) hafta davomida nima yeganini kuzatish
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {lavkaWeeklyHistory.length} ta filial
                </span>
              </div>

              {lavkaWeeklyHistory.length === 0 ? (
                <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl p-3.5 text-center text-[11px] text-slate-400">
                  Oxirgi 7 kunda Lavka filiallari bo‘yicha zakaz tarixi hali yozilmagan.
                  <br />
                  <span className="text-[10px] text-slate-500">
                    Namuna: <code className="text-cyan-300">Zakaz(Lavka) 1: farxadskiy✅b → 6 Osh</code>
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {lavkaWeeklyHistory.map((branchRec) => (
                    <div
                      key={branchRec.groupTitle}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between border-b border-slate-850 pb-1">
                        <span className="text-xs font-bold text-white">🏪 {branchRec.groupTitle}</span>
                        <span className="text-[10px] text-slate-400">{branchRec.dishes.length} xil taom</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {branchRec.dishes.map((d) => {
                          const repeatedWarning = d.dates.length >= 2 || d.orderCount >= 2;
                          return (
                            <div
                              key={d.foodName}
                              className={`px-2 py-1 rounded-lg border text-[10px] flex items-center gap-1.5 ${
                                repeatedWarning
                                  ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                                  : 'bg-slate-900 border-slate-800 text-slate-200'
                              }`}
                            >
                              <span className="font-bold">{d.foodName}</span>
                              <span className="text-cyan-300 font-black">{d.totalQuantity} ta</span>
                              <span className="text-[9px] text-slate-400">
                                ({d.dates.map((dt) => dt.slice(5)).join(', ')})
                              </span>
                              {repeatedWarning && (
                                <span className="text-[9px] font-black px-1 rounded bg-amber-500 text-slate-950">
                                  {Math.max(d.dates.length, d.orderCount)}x hafta
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 2: 📦 ZAKAZ (Live Dish Sold / Remaining / Set vs Bitali / Excess / Osiyo vs Ishonch) */}
        {/* ===================================================================== */}
        {currentTab === 'orders' && (
          <div className="space-y-3">
            {/* Osiyo vs Ishonchli Branch Separation Summary (Portions ONLY, no manual input, no status workflow!) */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-3 space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-amber-400">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> Osiyo Catering
                  </span>
                </div>
                <div className="text-lg font-black text-white">{osiyoSoldPortionsTotal} ta sotildi</div>
                <div className="text-[10px] text-slate-400">
                  {osiyoOrders.length} ta zakaz (Setli + Bittali)
                </div>
              </div>

              <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-3 space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-sky-400">
                  <span className="flex items-center gap-1">
                    <Store className="w-3.5 h-3.5" /> Ishonchli Taom
                  </span>
                </div>
                <div className="text-lg font-black text-white">{ishonchSoldPortionsTotal} ta sotildi</div>
                <div className="text-[10px] text-slate-400">
                  {ishonchOrders.length} ta zakaz (Faqat Bittali)
                </div>
              </div>
            </div>

            {/* Dish-by-Dish Real-Time AI Sales & Stock Breakdown */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs px-1 text-slate-400 font-semibold">
                <span>OVQATLAR RO‘YXATI — SOTILDI, QOLDI VA PERESIPKA</span>
                <span>{foods.length} ta taom</span>
              </div>

              {foods.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-2">
                  <UtensilsCrossed className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-300 font-bold">Bugungi menyu va zakazlar hali yo‘q</p>
                  <p className="text-[11px] text-slate-500">
                    Kollektiv menyusi va Telegram guruh zakazlari kelishi bilan har bir taomning sotilgani va qoldig‘i shu yerda chiqadi.
                  </p>
                </div>
              ) : (
                foods.map((food) => {
                  const plannedBase = (food.set_planned_count || 0) + (food.single_planned_count || 0);
                  const excessTotal = (food.set_excess_count || 0) + (food.single_excess_count || 0);
                  const totalCooked = calculateTotalCooked(food);
                  const totalSoldOrGiven = calculateDispatchedOrSold(food);
                  const mainRemaining = calculateMainKitchenRemainingStock(food);
                  const setRemaining = calculateSetRemainingBalance(food);
                  const bitaliRemaining = calculateBitaliRemainingBalance(food);
                  const branchCounts = branchDishSoldMap.get(food.id) || branchDishSoldMap.get(food.food_name.toLowerCase()) || { osiyo: 0, ishonch: 0 };
                  const ishonchGivenOrSold = Math.max(food.ishonch_given_count || 0, branchCounts.ishonch);
                  const osiyoDishSold = Math.max(
                    0,
                    (food.set_sold_count || 0) +
                      (food.single_sold_count || 0) +
                      (food.lavka_given_count || 0) +
                      (food.mahalla_given_count || 0) -
                      branchCounts.ishonch
                  );
                  const setShortage = !food.is_bitali_only && (food.set_planned_count || 0) > 0 && setRemaining < 0 ? Math.abs(setRemaining) : 0;
                  const bitaliShortage = totalCooked > 0 && bitaliRemaining < 0 ? Math.abs(bitaliRemaining) : 0;

                  return (
                    <div
                      key={food.id}
                      className={`bg-slate-900 border rounded-2xl p-3 space-y-2.5 ${
                        setShortage > 0 || bitaliShortage > 0 ? 'border-rose-500/60' : 'border-slate-800'
                      }`}
                    >
                      {/* Dish Top Header + +Oshiqcha Action */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="font-bold text-sm text-white">{food.food_name}</span>
                            {(food.replate_needed || 0) > 0 && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                                <Shuffle className="w-2.5 h-2.5" /> Set➔Bit: {food.replate_needed}
                              </span>
                            )}
                            {(food.replate_to_set || 0) > 0 && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                                <Shuffle className="w-2.5 h-2.5" /> Bit➔Set: {food.replate_to_set}
                              </span>
                            )}
                            {(setShortage > 0 || bitaliShortage > 0) && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-rose-500/25 text-rose-300 border border-rose-500/40">
                                ⚠️ Yetmayapti: -{setShortage + bitaliShortage} ta
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Reja: <strong className="text-slate-200">{plannedBase}</strong>
                            {excessTotal > 0 && (
                              <span className="text-amber-300 font-bold"> (+{excessTotal} oshiqcha)</span>
                            )}{' '}
                            = Jami: <strong className="text-white">{totalCooked} ta</strong>
                          </div>
                        </div>

                        {!isHistorical && (
                          <button
                            type="button"
                            onClick={() => handleOpenPlanEdit(food)}
                            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0"
                            title="Oshpaz ko‘proq chiqargan bo‘lsa oshiqcha sonini qo‘shing"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Oshiqcha</span>
                          </button>
                        )}
                      </div>

                      {/* 4-Column Stock Matrix: Sotildi | Jami Qoldi | Bitali Qoldi | Setli Qoldi */}
                      <div className="grid grid-cols-4 gap-1.5 bg-slate-950 p-2 rounded-xl border border-slate-850 text-center">
                        <div>
                          <div className="text-[9px] text-emerald-400 font-semibold">Sotildi</div>
                          <div className="text-sm font-black text-emerald-400 mt-0.5">{totalSoldOrGiven}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-amber-400 font-semibold">Jami Qoldi</div>
                          <div className={`text-sm font-black mt-0.5 ${mainRemaining < 0 ? 'text-rose-400' : 'text-amber-400'}`}>
                            {mainRemaining}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-blue-300 font-semibold">Bitali Qoldi</div>
                          <div className={`text-sm font-black mt-0.5 ${bitaliRemaining < 0 ? 'text-rose-400' : bitaliRemaining === 0 ? 'text-amber-300' : 'text-white'}`}>
                            {bitaliRemaining}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-purple-300 font-semibold">Setli Qoldi</div>
                          <div className={`text-sm font-black mt-0.5 ${!food.is_bitali_only && setRemaining < 0 ? 'text-rose-400' : 'text-white'}`}>
                            {food.is_bitali_only ? '—' : setRemaining}
                          </div>
                        </div>
                      </div>

                      {/* Osiyo vs Ishonchli Taom Breakdown Row */}
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-850 text-slate-300">
                        <span>
                          👑 Osiyo sotuv:{' '}
                          <strong className="text-amber-300">
                            {osiyoDishSold} ta
                          </strong>
                        </span>
                        <span>
                          🏢 Ishonchli Taom:{' '}
                          <strong className="text-sky-300">{ishonchGivenOrSold} ta</strong>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Separate Osiyo vs Ishonchli Taom Telegram Orders List (NO statuses, NO revenue) */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white">Guruhlardan Tushgan Zakazlar</h4>
                <div className="flex items-center gap-1 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setZakazBranchView('all')}
                    className={`px-2 py-0.5 rounded-md ${
                      zakazBranchView === 'all' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Hammasi ({activeGroupOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setZakazBranchView('osiyo')}
                    className={`px-2 py-0.5 rounded-md ${
                      zakazBranchView === 'osiyo' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Osiyo ({osiyoOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setZakazBranchView('ishonch')}
                    className={`px-2 py-0.5 rounded-md ${
                      zakazBranchView === 'ishonch' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Ishonchli ({ishonchOrders.length})
                  </button>
                </div>
              </div>

              {(() => {
                const list =
                  zakazBranchView === 'osiyo'
                    ? osiyoOrders
                    : zakazBranchView === 'ishonch'
                    ? ishonchOrders
                    : activeGroupOrders;

                if (list.length === 0) {
                  return (
                    <div className="text-center py-4 text-[11px] text-slate-500">
                      Hozircha guruh zakazlari kelmagan.
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    {list.map((order) => (
                      <div
                        key={order.id}
                        className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-xs font-black text-amber-400">{order.orderNumber}</span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                order.branch === 'ishonch'
                                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {order.branch === 'ishonch' ? 'Ishonchli Taom' : 'Osiyo Catering'}
                            </span>
                            {order.channel === 'lavka' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                🏪 {order.groupTitle || 'Lavka'}
                              </span>
                            )}
                            {order.channel === 'mahalla' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                🏘️ Mahalla
                              </span>
                            )}
                            {order.isManuallyEdited && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                ✏️ Tuzatilgan
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">{order.targetTime}</span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {order.items.map((it, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-200"
                            >
                              {it.foodName}: <strong className="text-amber-300">{it.quantity} ta</strong>{' '}
                              <span className="text-[9px] text-slate-400">
                                ({it.containerType === 'set' ? 'Setli' : 'Bitali'})
                              </span>
                            </span>
                          ))}
                        </div>

                        {order.notes && (
                          <div className="text-[10px] text-slate-400 truncate">
                            Izoh: <span className="text-slate-300">{order.notes}</span>
                          </div>
                        )}

                        {!isHistorical && (
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-900">
                            <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap">
                              Jami: <strong className="text-slate-200">{order.totalQuantity} ta</strong> •{' '}
                              {(order.totalAmount || 0).toLocaleString('uz-UZ')} so‘m
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingGroupOrder(order)}
                              disabled={isUpdating}
                              aria-label={`${order.orderNumber} zakazini tahrirlash yoki o‘chirish`}
                              className="min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Tahrirlash</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 3: 🏪 LAVKA GURUHLARI & 🏘️ MAHALLA CATERING */}
        {/* ===================================================================== */}
        {currentTab === 'channels' && (
          <div className="space-y-3">
            {/* Dual Summary Banner */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-cyan-300">🏪 Lavka Guruhlari</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-bold">
                    Bittali
                  </span>
                </div>
                <div className="text-xl font-black text-white">{lavkaGroupsAgg.totalPortions} ta</div>
                <div className="text-[10px] text-slate-400">
                  {lavkaGroupsAgg.groups.length} ta guruh • {activeLavkaOrders.length} ta zakaz
                </div>
              </div>

              <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-300">🏘️ Mahalla Catering</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                    Bittali
                  </span>
                </div>
                <div className="text-xl font-black text-white">{mahallaAgg.totalPortions} ta</div>
                <div className="text-[10px] text-slate-400">
                  {mahallaAgg.orders.length} ta ro‘yxat • {mahallaAgg.totalEdits} marta edit
                </div>
              </div>
            </div>

            {/* SECTION A: LAVKA GURUHLARI BREAKDOWN */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                      <Store className="w-4 h-4 shrink-0" />
                      <span>Lavka Guruhlari (Umumiy &amp; Ovqatlar Kesimi)</span>
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Qaysi Lavka guruhi qaysi ovqatdan (Osh, Say...) nechta olgani
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-xs font-black text-white bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-1 rounded-xl">
                    Jami: {lavkaGroupsAgg.totalPortions} ta
                  </span>
                </div>

              {/* Overall Lavka Dishes Totals */}
              {lavkaGroupsAgg.dishTotals.length > 0 && (
                <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Barcha Lavkalar Bo‘yicha Jami Ovqatlar:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lavkaGroupsAgg.dishTotals.map((d) => (
                      <div
                        key={d.foodName}
                        className="px-2 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-[11px] flex items-center gap-1.5"
                      >
                        <span className="text-slate-200 font-semibold">{d.foodName}:</span>
                        <span className="text-cyan-300 font-black">{d.quantity} ta</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Per-Lavka Group Cards */}
              {lavkaGroupsAgg.groups.length > 0 ? (
                <div className="space-y-2">
                  {lavkaGroupsAgg.groups.map((grp) => (
                    <div
                      key={grp.title}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between border-b border-slate-850 pb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white">🏪 {grp.title}</span>
                          {grp.orderCount > 0 && (
                            <span className="text-[9px] text-slate-400 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                              {grp.orderCount} ta zakaz
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-black text-cyan-300">
                          {grp.totalPortions} ta
                        </span>
                      </div>
                      <div className="space-y-1">
                        {Array.from(grp.dishes.values()).map((d) => (
                          <div key={d.foodName} className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">• {d.foodName}</span>
                            <span className="font-bold text-white">{d.quantity} ta (Bittali)</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl p-4 text-center text-[11px] text-slate-400">
                  Hozircha Lavka guruhlari zakazi kiritilmagan. Guruhga{' '}
                  <code className="text-cyan-300">Zakaz(Lavka) 1: farxadskiy✅b</code> shaklida yuboring.
                </div>
              )}
            </div>

            {/* SECTION B: MAHALLA CATERING BREAKDOWN WITH EXACT HH:MM TIMESTAMPS */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>Mahalla Catering (Umumiy &amp; Vaqt Tarixi)</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Qaysi soatda qaysi ovqat qo‘shilgani va jami hisob-kitob
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs font-black text-white bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-xl">
                  Jami: {mahallaAgg.totalPortions} ta
                </span>
              </div>

              {/* Overall Mahalla Dish Totals */}
              {mahallaAgg.dishTotals.length > 0 ? (
                <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Mahalla Catering — Taomlar Jami (Bittali):
                  </div>
                  <div className="space-y-1">
                    {mahallaAgg.dishTotals.map((d) => (
                      <div
                        key={d.foodName}
                        className="flex items-center justify-between text-xs py-1 border-b border-slate-900 last:border-b-0"
                      >
                        <span className="font-semibold text-white">• {d.foodName}</span>
                        <span className="font-black text-emerald-400">{d.quantity} ta</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl p-4 text-center text-[11px] text-slate-400">
                  Hozircha Mahalla Catering zakazi yo‘q. Admindan xabar kelganda yoki edit qilinganda soati bilan shu yerda chiqadi.
                </div>
              )}

              {/* Individual Mahalla Batches with Chronological Timestamped Additions */}
              {mahallaAgg.orders.length > 0 && (
                <div className="space-y-2">
                  {mahallaAgg.orders.map((mo) => (
                    <div
                      key={mo.id}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-emerald-300">{mo.orderNumber}</span>
                          {mo.editCount && mo.editCount > 0 ? (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              ✏️ Edit x{mo.editCount}
                            </span>
                          ) : null}
                        </div>
                        <span className="font-black text-white">{mo.totalQuantity} porsiya</span>
                      </div>

                      {/* Exact HH:MM Timestamp Log */}
                      {mo.editHistory && mo.editHistory.length > 0 ? (
                        <div className="space-y-1.5 pt-1 border-t border-slate-900">
                          <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">
                            Soatlar Bo‘yicha Kelgan / Qo‘shilgan Ovqatlar:
                          </div>
                          {mo.editHistory.map((ev, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-2 text-[11px] bg-slate-900/70 p-1.5 rounded-lg border border-slate-850"
                            >
                              <span className="font-mono font-bold text-amber-300 shrink-0 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {ev.timeLabel}
                              </span>
                              <div className="flex-1 text-slate-200">
                                <span className="text-[9px] font-bold uppercase text-slate-400 mr-1.5">
                                  {ev.isInitial ? '(Boshlang‘ich)' : '(+Qo‘shildi)'}:
                                </span>
                                {ev.addedItems.map((ai) => `${ai.foodName} +${ai.quantity}`).join(', ')}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1 text-[10px]">
                          {mo.items.map((it, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                            >
                              {it.foodName}: <strong className="text-emerald-300">{it.quantity}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 4: ⚡ QOLDIQLAR & PERESIPKA (With Excess Support) */}
        {/* ===================================================================== */}
        {currentTab === 'sales' && (
          <div className="space-y-3">
            {/* Filter pills */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-0.5 no-scrollbar text-xs">
              <button
                type="button"
                onClick={() => setFoodTypeFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  foodTypeFilter === 'all'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                Hammasi ({foods.length})
              </button>
              <button
                type="button"
                onClick={() => setFoodTypeFilter('set')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  foodTypeFilter === 'set'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                🍱 Setli Idish
              </button>
              <button
                type="button"
                onClick={() => setFoodTypeFilter('bitali')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  foodTypeFilter === 'bitali'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                📦 Bitali Idish
              </button>
              <button
                type="button"
                onClick={() => setFoodTypeFilter('bitali_only')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  foodTypeFilter === 'bitali_only'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                🍲 Faqat Bitali
              </button>
            </div>

            {/* Food Cards */}
            <div className="space-y-2.5">
              {filteredFoods.map((food) => {
                const totalCooked = calculateTotalCooked(food);
                const setBalance = calculateSetRemainingBalance(food);
                const bitaliBalance = calculateBitaliRemainingBalance(food);
                const mainKitchenRemaining = calculateMainKitchenRemainingStock(food);
                const excessTotal = (food.set_excess_count || 0) + (food.single_excess_count || 0);
                const branchTotal =
                  (food.ishonch_given_count || 0) +
                  (food.mahalla_given_count || 0) +
                  (food.lavka_given_count || 0);

                return (
                  <div
                    key={food.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5 shadow-sm"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-bold text-sm text-white">{food.food_name}</span>
                          {food.is_bitali_only ? (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                              Faqat Bitali
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/30 uppercase">
                              Set + Bitali
                            </span>
                          )}
                          {excessTotal > 0 && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              +{excessTotal} Oshiqcha
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Jami pishdi: <strong className="text-white">{totalCooked} ta</strong> • Qoldi:{' '}
                          <strong className="text-amber-400">{mainKitchenRemaining} ta</strong>
                        </div>
                      </div>

                      {/* Peresipka & Shortage Badges */}
                      <div className="flex flex-wrap items-center gap-1 justify-end">
                        {(food.replate_needed || 0) > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                            <Shuffle className="w-3 h-3" /> Set➔Bit +{food.replate_needed}
                          </span>
                        )}
                        {(food.replate_to_set || 0) > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                            <Shuffle className="w-3 h-3" /> Bit➔Set +{food.replate_to_set}
                          </span>
                        )}
                        {totalCooked > 0 && ((!food.is_bitali_only && (food.set_planned_count || 0) > 0 && setBalance < 0) || bitaliBalance < 0) && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-300 border border-rose-500/40">
                            ⚠️ Yetmayapti
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stock Grid: SETLI vs BITALI */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {/* Setli Container Card */}
                      <div
                        className={`p-2 rounded-xl border ${
                          food.is_bitali_only
                            ? 'bg-slate-950/40 border-slate-850 opacity-40'
                            : 'bg-slate-950 border-purple-900/40'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-purple-300">🍱 Setli Idish</span>
                          <span className={`font-bold ${!food.is_bitali_only && setBalance < 0 ? 'text-rose-400' : 'text-white'}`}>
                            {food.is_bitali_only ? '—' : `${setBalance} qoldi`}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 flex justify-between">
                          <span>
                            Reja: {food.set_planned_count}
                            {(food.set_excess_count || 0) > 0 && (
                              <strong className="text-amber-300"> (+{food.set_excess_count})</strong>
                            )}
                          </span>
                          <span className="text-emerald-400">Sotildi: {food.set_sold_count}</span>
                        </div>
                        {!food.is_bitali_only && (
                          <div className="mt-2 flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleSale(food.id, 'set', 1)}
                              disabled={setBalance <= 0 || isUpdating || isHistorical}
                              className="flex-1 py-1 rounded-lg bg-purple-950/80 hover:bg-purple-900 text-purple-200 text-[10px] font-bold border border-purple-700/50 active:scale-95 transition-all disabled:opacity-30"
                            >
                              +1 Set
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSale(food.id, 'set', 5)}
                              disabled={setBalance < 5 || isUpdating || isHistorical}
                              className="flex-1 py-1 rounded-lg bg-purple-950/80 hover:bg-purple-900 text-purple-200 text-[10px] font-bold border border-purple-700/50 active:scale-95 transition-all disabled:opacity-30"
                            >
                              +5 Set
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Bitali Container Card */}
                      <div className="p-2 rounded-xl border bg-slate-950 border-blue-900/40">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-blue-300">📦 Bitali Idish</span>
                          <span className={`font-bold ${bitaliBalance < 0 ? 'text-rose-400' : bitaliBalance === 0 ? 'text-amber-300' : 'text-white'}`}>
                            {bitaliBalance} qoldi
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 flex justify-between">
                          <span>
                            Reja: {food.single_planned_count}
                            {(food.single_excess_count || 0) > 0 && (
                              <strong className="text-amber-300"> (+{food.single_excess_count})</strong>
                            )}
                          </span>
                          <span className="text-emerald-400">Sotildi: {food.single_sold_count}</span>
                        </div>
                        <div className="mt-2 flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleSale(food.id, 'single', 1)}
                            disabled={isUpdating || isHistorical}
                            className="flex-1 py-1 rounded-lg bg-blue-950/80 hover:bg-blue-900 text-blue-200 text-[10px] font-bold border border-blue-700/50 active:scale-95 transition-all disabled:opacity-30"
                          >
                            +1 Bitali
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSale(food.id, 'single', 5)}
                            disabled={isUpdating || isHistorical}
                            className="flex-1 py-1 rounded-lg bg-blue-950/80 hover:bg-blue-900 text-blue-200 text-[10px] font-bold border border-blue-700/50 active:scale-95 transition-all disabled:opacity-30"
                          >
                            +5 Bitali
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons: Branch Dispatch & Manual Peresipka */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-850">
                      <div className="text-[10px] text-slate-400">
                        Filiallarga: <strong className="text-slate-200">{branchTotal} ta</strong>
                        <span className="text-[9px] text-slate-500 ml-1">
                          (Ishonch: {food.ishonch_given_count || 0})
                        </span>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        {!food.is_bitali_only && food.set_planned_count > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPeresipkaModalFood(food);
                              setPeresipkaCountInput(10);
                            }}
                            disabled={isHistorical}
                            className="px-2 py-1 rounded-lg bg-purple-900/30 hover:bg-purple-900/50 text-purple-300 font-bold text-[10px] border border-purple-500/30 flex items-center gap-1 active:scale-95 transition-all"
                          >
                            <Shuffle className="w-3 h-3" /> Peresipka
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setBranchModalFood(food);
                            setBranchQuantity(20);
                            setBranchAction('dispatch');
                          }}
                          disabled={isHistorical}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-[10px] border border-amber-500/40 flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <Truck className="w-3 h-3" /> Filialga berish
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 5: 💳 HISOB & TO‘LOV HOLATI (Naqt / Karta / Qarz / Kutilmoqda)    */}
        {/* Zero company P&L/profit leaked here — syncs directly to Manager Kassa! */}
        {/* ===================================================================== */}
        {currentTab === 'debts' && (
          <div className="space-y-3">
            {/* Header & 4-status Filters */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-amber-400" />
                    <span>Hisob & To‘lov Holati (Mijozlar)</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Zakaz egasining Telegram @username, to‘lov summasi va holatini belgilang — Menejer kassasiga darhol sinxronlanadi.
                  </p>
                </div>
                <span className="text-[10px] font-black px-2 py-1 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                  {activeGroupOrders.length} zakaz
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setDebtFilter('all')}
                  className={`py-1.5 px-1 rounded-xl border transition-all ${
                    debtFilter === 'all'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Jami ({activeGroupOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDebtFilter('pending')}
                  className={`py-1.5 px-1 rounded-xl border transition-all ${
                    debtFilter === 'pending'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-slate-950 text-amber-300 border-slate-800'
                  }`}
                >
                  ⏳ Kut ({paymentStatusCounts.pending})
                </button>
                <button
                  type="button"
                  onClick={() => setDebtFilter('debt')}
                  className={`py-1.5 px-1 rounded-xl border transition-all ${
                    debtFilter === 'debt'
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-slate-950 text-rose-300 border-slate-800'
                  }`}
                >
                  🔴 Qarz ({paymentStatusCounts.debt})
                </button>
                <button
                  type="button"
                  onClick={() => setDebtFilter('paid_cash')}
                  className={`py-1.5 px-1 rounded-xl border transition-all ${
                    debtFilter === 'paid_cash'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                      : 'bg-slate-950 text-emerald-300 border-slate-800'
                  }`}
                >
                  💵 Naqt ({paymentStatusCounts.paid_cash})
                </button>
                <button
                  type="button"
                  onClick={() => setDebtFilter('paid_card')}
                  className={`py-1.5 px-1 rounded-xl border transition-all ${
                    debtFilter === 'paid_card'
                      ? 'bg-sky-500 text-slate-950 border-sky-500'
                      : 'bg-slate-950 text-sky-300 border-slate-800'
                  }`}
                >
                  💳 Karta ({paymentStatusCounts.paid_card})
                </button>
              </div>
            </div>

            {([
              {
                title: 'Osiyo Catering Zakazlari',
                orders: filteredOsiyoDebtOrders,
                borderClass: 'border-amber-500/30',
                titleClass: 'text-amber-300',
                numberClass: 'text-amber-400',
                Icon: Building2,
                emptyText: 'Osiyo Catering bo‘yicha mos zakaz topilmadi.',
              },
              {
                title: 'Ishonchli Taom Zakazlari',
                orders: filteredIshonchDebtOrders,
                borderClass: 'border-sky-500/30',
                titleClass: 'text-sky-300',
                numberClass: 'text-sky-400',
                Icon: Store,
                emptyText: 'Ishonchli Taom bo‘yicha mos zakaz topilmadi.',
              },
            ] as const).map((section) => {
              const SectionIcon = section.Icon;
              return (
                <div key={section.title} className={`bg-slate-900 border ${section.borderClass} rounded-2xl p-3.5 space-y-2.5`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${section.titleClass} flex items-center gap-1.5`}>
                      <SectionIcon className="w-4 h-4" />
                      <span>{section.title}</span>
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {section.orders.length} ta zakaz
                    </span>
                  </div>

                  {section.orders.length === 0 ? (
                    <div className="text-center py-4 text-[11px] text-slate-500">
                      {section.emptyText}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {section.orders.map((ord) => {
                        const pStatus = resolveGroupOrderPaymentStatus(ord);
                        const effectiveAmt =
                          paymentAmountsDraft[ord.id] !== undefined
                            ? paymentAmountsDraft[ord.id]
                            : resolveGroupOrderEffectiveAmount(ord);
                        const currentUsername = paymentUsernamesDraft[ord.id] ?? ord.clientUsername ?? '';

                        const cardStyle =
                          pStatus === 'debt'
                            ? 'bg-rose-950/30 border-rose-500/50'
                            : pStatus === 'paid_cash'
                            ? 'bg-emerald-950/20 border-emerald-500/40'
                            : pStatus === 'paid_card'
                            ? 'bg-sky-950/20 border-sky-500/40'
                            : 'bg-slate-950 border-amber-500/30';

                        return (
                          <div key={ord.id} className={`p-3 rounded-xl border space-y-2 ${cardStyle}`}>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-xs font-black ${section.numberClass}`}>{ord.orderNumber}</span>
                                {ord.groupTitle && (
                                  <span className="text-[10px] text-slate-300 font-semibold">({ord.groupTitle})</span>
                                )}
                                {ord.clientUsername && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                    @{ord.clientUsername.replace(/^@/, '')}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {pStatus === 'paid_cash' && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    💵 NAQT
                                  </span>
                                )}
                                {pStatus === 'paid_card' && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                                    💳 KARTA
                                  </span>
                                )}
                                {pStatus === 'debt' && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500 text-white">
                                    🔴 QARZ
                                  </span>
                                )}
                                {pStatus === 'pending' && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                    ⏳ KUTILMOQDA
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-slate-400">{ord.targetTime}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                              <div className="min-w-0">
                                {ord.items.map((it) => `${it.foodName} (${it.quantity} ta)`).join(', ')}
                                {ord.clientPhone && ord.clientPhone !== 'Kiritilmagan' && (
                                  <span className="ml-2 text-slate-400 font-mono inline-flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> {ord.clientPhone}
                                  </span>
                                )}
                              </div>
                              {!isHistorical && (
                                <button
                                  type="button"
                                  onClick={() => setEditingGroupOrder(ord)}
                                  aria-label={`${ord.orderNumber} tarkibini tuzatish`}
                                  className="min-h-[36px] px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Tuzatish</span>
                                </button>
                              )}
                            </div>

                            {!isHistorical && (
                              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                                <div className="grid grid-cols-12 gap-1.5">
                                  <input
                                    type="text"
                                    aria-label={`${ord.orderNumber} telegram username`}
                                    placeholder="@username"
                                    value={currentUsername}
                                    onChange={(e) =>
                                      setPaymentUsernamesDraft((prev) => ({
                                        ...prev,
                                        [ord.id]: e.target.value,
                                      }))
                                    }
                                    className="col-span-6 sm:col-span-4 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] font-mono text-indigo-300 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    step="1000"
                                    aria-label={`${ord.orderNumber} to‘lov summasi`}
                                    value={effectiveAmt || ''}
                                    onChange={(e) =>
                                      setPaymentAmountsDraft((prev) => ({
                                        ...prev,
                                        [ord.id]: parseInt(e.target.value, 10) || 0,
                                      }))
                                    }
                                    placeholder="Summa"
                                    className="col-span-6 sm:col-span-4 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] font-mono font-bold text-white focus:outline-none focus:border-amber-500"
                                  />
                                  <input
                                    type="text"
                                    aria-label={`${ord.orderNumber} to‘lov izohi`}
                                    placeholder="Izoh (masalan: Payshanba o‘tkazadi)..."
                                    value={debtNotesDraft[ord.id] ?? ord.debtNote ?? ''}
                                    onChange={(e) =>
                                      setDebtNotesDraft((prev) => ({ ...prev, [ord.id]: e.target.value }))
                                    }
                                    className="col-span-12 sm:col-span-4 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                                  />
                                </div>

                                <div className="grid grid-cols-4 gap-1">
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleUpdatePaymentStatus(ord, 'paid_cash')}
                                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                      pStatus === 'paid_cash'
                                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                                        : 'bg-slate-900 hover:bg-slate-800 text-emerald-300 border-slate-800'
                                    }`}
                                  >
                                    💵 Naqt
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleUpdatePaymentStatus(ord, 'paid_card')}
                                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                      pStatus === 'paid_card'
                                        ? 'bg-sky-600 text-white border-sky-500 shadow-xs'
                                        : 'bg-slate-900 hover:bg-slate-800 text-sky-300 border-slate-800'
                                    }`}
                                  >
                                    💳 Karta
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleUpdatePaymentStatus(ord, 'debt')}
                                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                      pStatus === 'debt'
                                        ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                                        : 'bg-slate-900 hover:bg-slate-800 text-rose-300 border-slate-800'
                                    }`}
                                  >
                                    🔴 Qarz
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleUpdatePaymentStatus(ord, 'pending')}
                                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                      pStatus === 'pending'
                                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                                        : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-slate-800'
                                    }`}
                                  >
                                    ⏳ Kutish
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ========================================================================= */}
      {/* MODAL 1: 20:00 EVENING REMINDER PREVIEW */}
      {/* ========================================================================= */}
      {reminderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">20:00 Menyu Eslatmasi</h3>
                  <span className="text-[10px] text-slate-400">Kollektiv guruhiga yuboriladi</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReminderModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div
              className="bg-slate-950 p-3 rounded-xl border border-slate-850 text-xs text-slate-200 font-mono whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto"
              dangerouslySetInnerHTML={{ __html: reminderPreviewText }}
            />

            <div className="pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setReminderModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
              >
                Tushundim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: PERESIPKA (Set ➔ Bitali Auto-Conversion) */}
      {/* ========================================================================= */}
      {peresipkaModalFood && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-300 flex items-center justify-center">
                  <Shuffle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Peresipka Amaliyoti (Set ➔ Bitali)</h3>
                  <span className="text-[10px] text-slate-400">{peresipkaModalFood.food_name}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPeresipkaModalFood(null)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Mavjud Setli qoldiq:</span>
                <strong className="text-purple-300">
                  {calculateSetRemainingBalance(peresipkaModalFood)} dona
                </strong>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Joriy Bitali qoldiq:</span>
                <strong className="text-blue-300">
                  {calculateBitaliRemainingBalance(peresipkaModalFood)} dona
                </strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Konvertatsiya qilinadigan miqdor (dona):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={calculateSetRemainingBalance(peresipkaModalFood)}
                  value={peresipkaCountInput}
                  onChange={(e) => setPeresipkaCountInput(parseInt(e.target.value, 10) || 1)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={() => setPeresipkaCountInput(10)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => setPeresipkaCountInput(25)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                >
                  +25
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setPeresipkaModalFood(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleConfirmPeresipka}
                disabled={isUpdating}
                className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md shadow-purple-600/30 flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Peresipkani tasdiqlash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: BRANCH TRANSFER (Ishonch / Mahalla / Lavka) */}
      {/* ========================================================================= */}
      {branchModalFood && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Filialga Jo‘natish / Qaytarish</h3>
                  <span className="text-[10px] text-slate-400">{branchModalFood.food_name}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBranchModalFood(null)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBranchAction('dispatch')}
                className={`py-1.5 rounded-lg transition-all ${
                  branchAction === 'dispatch' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Jo‘natish (Dispatch)
              </button>
              <button
                type="button"
                onClick={() => setBranchAction('return')}
                className={`py-1.5 rounded-lg transition-all ${
                  branchAction === 'return' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Qaytarish (Return)
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">Filialni tanlang:</label>
              <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setBranchSelected('ishonch')}
                  className={`py-2 px-1 rounded-xl border text-[11px] ${
                    branchSelected === 'ishonch'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Ishonchli Taom
                </button>
                <button
                  type="button"
                  onClick={() => setBranchSelected('mahalla')}
                  className={`py-2 px-1 rounded-xl border text-[11px] ${
                    branchSelected === 'mahalla'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Mahalla Catering
                </button>
                <button
                  type="button"
                  onClick={() => setBranchSelected('lavka')}
                  className={`py-2 px-1 rounded-xl border text-[11px] ${
                    branchSelected === 'lavka'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Lavka Groups
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">Miqdor (porsiya):</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={branchQuantity}
                  onChange={(e) => setBranchQuantity(parseInt(e.target.value, 10) || 1)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setBranchQuantity(10)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => setBranchQuantity(50)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                >
                  +50
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setBranchModalFood(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleConfirmBranchTransfer}
                disabled={isUpdating}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{branchAction === 'dispatch' ? 'Filialga jo‘natish' : 'Qaytarib olish'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: ADMIN PLAN & OSHIQCHA EDIT MODAL */}
      {/* ========================================================================= */}
      {editPlanFood && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Reja va Oshiqcha Ovqatlarni Tahrirlash</h3>
                  <span className="text-[10px] text-slate-400">{editPlanFood.food_name}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditPlanFood(null)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {!editPlanFood.is_bitali_only && (
                <div>
                  <label className="text-[11px] font-semibold text-purple-300">
                    🍱 Setli Idish Rejasi (dona):
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editSetPlanned}
                    onChange={(e) => setEditSetPlanned(parseInt(e.target.value, 10) || 0)}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-blue-300">
                  📦 Bitali Idish Rejasi (dona):
                </label>
                <input
                  type="number"
                  min={0}
                  value={editSinglePlanned}
                  onChange={(e) => setEditSinglePlanned(parseInt(e.target.value, 10) || 0)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-850">
                {!editPlanFood.is_bitali_only && (
                  <div>
                    <label className="text-[10px] text-amber-300 font-semibold">Set Oshiqcha (+):</label>
                    <input
                      type="number"
                      min={0}
                      value={editSetExcess}
                      onChange={(e) => setEditSetExcess(parseInt(e.target.value, 10) || 0)}
                      className="w-full mt-0.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}
                <div>
                  <label className="text-[10px] text-amber-300 font-semibold">Bitali Oshiqcha (+):</label>
                  <input
                    type="number"
                    min={0}
                    value={editSingleExcess}
                    onChange={(e) => setEditSingleExcess(parseInt(e.target.value, 10) || 0)}
                    className="w-full mt-0.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditPlanFood(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleSavePlan}
                disabled={isUpdating}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Saqlash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: MANUAL GROUP ORDER EDIT & ERRONEOUS ORDER DELETE                 */}
      {/* ========================================================================= */}
      {editingGroupOrder && !isHistorical && (
        <GroupOrderEditModal
          order={editingGroupOrder}
          foods={foods}
          isSaving={isUpdating}
          onClose={() => setEditingGroupOrder(null)}
          onSave={handleSaveGroupOrderCorrection}
          onDelete={handleDeleteGroupOrder}
        />
      )}
    </div>
  );
};
