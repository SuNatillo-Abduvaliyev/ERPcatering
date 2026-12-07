import {
  MeasurementUnit,
  Recipe,
  InventoryItem,
  Dish,
  KitchenUsageReport,
  KitchenUsageReportItem,
  KitchenUsageReportDishSummary,
  UsageVarianceStatus,
  CashTransaction,
  GroupOrder,
  Order,
  ProductionForecast,
  OrderPaymentStatus,
  FoodCalculatorItem,
} from '../types';
import { ParsedDailyMenuResult } from './menuParser';
import { getTashkentDateKey } from './tashkentTime';
import {
  calculateBitaliRemainingBalance,
  calculateDispatchedOrSold,
  calculateMainKitchenRemainingStock,
  calculateSetRemainingBalance,
  calculateTotalCooked,
} from './foodCalculatorMath';

// ==============================================================================
// CATERING ERP MATEMATIKA VA AI ZANJIRI KALKULYATORI (calculator.ts)
// - Birliklar konvertatsiyasi (kg<->g, litr<->ml, quti/pachka<->asosiy birlik)
// - Chiqindi foizi (Brutto/Netto) va 1 porsiya taom tannarxini hisoblash
// - Oshpaz sarf hisobotini ombor bilan idempotent (1 martalik) ayirish
// - FIFO yaroqlilik muddati, kassa KPI va AI nazorat ogohlantirishlari
// ==============================================================================
export interface PackConversionMeta {
  pack_size?: number;
  pack_unit?: MeasurementUnit;
}

export function formatMeasurementUnit(unit: MeasurementUnit, customLabel?: string): string {
  switch (unit) {
    case 'kg':
      return 'kg';
    case 'g':
      return 'g';
    case 'l':
      return 'litr';
    case 'ml':
      return 'ml';
    case 'pcs':
      return 'dona';
    case 'quti':
      return 'quti';
    case 'pachka':
      return 'pachka';
    case 'other':
      return customLabel?.trim() || 'boshqa';
    default:
      return unit;
  }
}

/**
 * Birliklar o'rtasida aniq konvertatsiya
 * kg <-> g (1 kg = 1000 g)
 * l <-> ml (1 l = 1000 ml)
 * quti / pachka / boshqa <-> base (pack_size * pack_unit orqali)
 */
export function convertUnit(
  value: number,
  from: MeasurementUnit,
  to: MeasurementUnit,
  packMeta?: PackConversionMeta
): number {
  if (from === to) return value;

  // Mass
  if (from === 'kg' && to === 'g') return value * 1000;
  if (from === 'g' && to === 'kg') return value / 1000;

  // Volume
  if (from === 'l' && to === 'ml') return value * 1000;
  if (from === 'ml' && to === 'l') return value / 1000;

  // Pack-to-base or base-to-pack conversion (masalan: 1 pachka = 500 g -> 0.5 kg)
  const isPackFrom = from === 'quti' || from === 'pachka' || from === 'other';
  const isPackTo = to === 'quti' || to === 'pachka' || to === 'other';
  if (packMeta?.pack_size && packMeta.pack_size > 0 && packMeta.pack_unit) {
    if (isPackFrom && !isPackTo) {
      const baseAmount = value * packMeta.pack_size;
      return convertUnit(baseAmount, packMeta.pack_unit, to);
    }
    if (!isPackFrom && isPackTo) {
      const inPackUnit = convertUnit(value, from, packMeta.pack_unit);
      return inPackUnit / packMeta.pack_size;
    }
  }

  // Boshqa mos kelmaydigan birliklar o'zgarmas qoladi
  return value;
}

/**
 * Chiqindi foizini hisoblash (Waste %)
 * Formula: ((Brutto - Netto) / Brutto) * 100
 */
export function calculateWastePercentage(gross: number, net: number): number {
  if (gross <= 0) return 0;
  if (net > gross) return 0;
  const waste = ((gross - net) / gross) * 100;
  return Math.round(waste * 10) / 10;
}

/**
 * Porsiya soniga qarab jami talab qilinadigan ingredient sarfini hisoblash (Brutto asosida)
 */
export function calculateIngredientUsage(grossPerBase: number, basePortions: number, targetPortions: number): number {
  if (basePortions <= 0 || targetPortions <= 0) return 0;
  const usage = (grossPerBase / basePortions) * targetPortions;
  return Math.round(usage * 1000) / 1000;
}

/**
 * Retseptdagi alohida ingredient qatorining ombor birligiga konvertatsiya qilingan narxi
 */
export function calculateIngredientLineCost(
  grossQuantity: number,
  recipeUnit: MeasurementUnit,
  invItem?: { avg_purchase_price: number; unit: MeasurementUnit; pack_size?: number; pack_unit?: MeasurementUnit }
): number {
  if (!invItem || grossQuantity <= 0) return 0;
  const normalizedQty = convertUnit(grossQuantity, recipeUnit, invItem.unit, {
    pack_size: invItem.pack_size,
    pack_unit: invItem.pack_unit,
  });
  return Math.round(normalizedQty * invItem.avg_purchase_price * 100) / 100;
}

/**
 * Texnologik karta va ombor xarid narxi asosida 1 porsiya taomning tannarxini hisoblash
 */
export function calculateDishPortionCost(
  recipe: Recipe,
  inventoryItems: Record<
    string,
    { avg_purchase_price: number; unit: MeasurementUnit; pack_size?: number; pack_unit?: MeasurementUnit }
  >
): number {
  if (!recipe || recipe.base_portions <= 0 || !recipe.ingredients?.length) {
    return 0;
  }

  let totalBatchCost = 0;

  for (const ing of recipe.ingredients) {
    const invItem = inventoryItems[ing.ingredient_id];
    if (!invItem) continue;
    totalBatchCost += calculateIngredientLineCost(ing.gross_quantity, ing.unit, invItem);
  }

  const costPerPortion = totalBatchCost / recipe.base_portions;
  return Math.round(costPerPortion);
}

/**
 * Talab qilingan miqdor va ombor qoldig'iga asoslanib xarid qilinishi kerak bo'lgan defitsitni hisoblash
 */
export function calculateProcurementDeficit(
  neededQuantity: number,
  currentStock: number,
  safetyBufferPercent: number = 0.05
): number {
  const stockWithBuffer = Math.max(0, currentStock);
  const totalRequired = neededQuantity * (1 + safetyBufferPercent);

  if (stockWithBuffer >= totalRequired) {
    return 0;
  }

  const deficit = totalRequired - stockWithBuffer;
  return Math.round(deficit * 100) / 100;
}

/**
 * Idempotentlik kaliti yaratish (Tarmoq yoki foydalanuvchi xatosidan himoya)
 */
export function generateIdempotencyKey(prefix: string, entityId: string, timestamp?: string): string {
  const ts = timestamp || getTashkentDateKey();
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanId = entityId.replace(/[^A-Za-z0-9_-]/g, '');
  return `${cleanPrefix}_${cleanId}_${ts}`;
}

export function computeUsageVariance(plannedQty: number, actualQty: number): {
  variance_quantity: number;
  variance_status: UsageVarianceStatus;
} {
  const diff = Math.round((actualQty - plannedQty) * 1000) / 1000;
  if (Math.abs(diff) < 0.0005) {
    return { variance_quantity: 0, variance_status: 'exact' };
  }
  return {
    variance_quantity: diff,
    variance_status: diff > 0 ? 'over' : 'under',
  };
}

/**
 * Ishlab chiqarilgan taomlar va texkartalar asosida kunlik xomashyo sarfini (ombor birligida) avtomatik hisoblash
 */
export function buildKitchenUsageItemsFromProduction(params: {
  producedDishes: Array<{ dish_id: string; dish_name: string; portions_produced: number }>;
  dishes: Dish[];
  recipes: Record<string, Recipe>;
  inventory: InventoryItem[];
  existingEdits?: Record<string, { actual_quantity: number; reason?: string }>;
}): {
  dishSummaries: KitchenUsageReportDishSummary[];
  items: KitchenUsageReportItem[];
} {
  const { producedDishes, dishes, recipes, inventory, existingEdits = {} } = params;
  const invMap = new Map<string, InventoryItem>(inventory.map((i) => [i.id, i]));
  const dishMap = new Map<string, Dish>(dishes.map((d) => [d.id, d]));

  const dishSummaries: KitchenUsageReportDishSummary[] = [];
  const aggMap = new Map<
    string,
    {
      ingredient_id: string;
      ingredient_name: string;
      planned_quantity: number;
      unit: MeasurementUnit;
      custom_unit_label?: string;
      current_stock_snapshot: number;
    }
  >();

  for (const prod of producedDishes) {
    if (prod.portions_produced <= 0) continue;
    const dish =
      dishMap.get(prod.dish_id) ||
      dishes.find(
        (d) =>
          d.name.toLowerCase().includes(prod.dish_name.toLowerCase()) ||
          prod.dish_name.toLowerCase().includes(d.name.toLowerCase())
      );

    const recipe = dish ? recipes[dish.recipe_id] : recipes[prod.dish_id];
    if (!recipe || recipe.base_portions <= 0) continue;

    dishSummaries.push({
      dish_id: dish?.id || prod.dish_id,
      dish_name: dish?.name || prod.dish_name,
      portions_produced: prod.portions_produced,
      recipe_id: recipe.id,
      recipe_version: recipe.version || 1,
    });

    for (const ing of recipe.ingredients) {
      const invItem = invMap.get(ing.ingredient_id);
      const targetUnit: MeasurementUnit = invItem ? invItem.unit : ing.unit;
      const rawRequired = calculateIngredientUsage(
        ing.gross_quantity,
        recipe.base_portions,
        prod.portions_produced
      );
      const normalizedPlanned = convertUnit(rawRequired, ing.unit, targetUnit, {
        pack_size: invItem?.pack_size,
        pack_unit: invItem?.pack_unit,
      });

      const existing = aggMap.get(ing.ingredient_id);
      if (existing) {
        existing.planned_quantity = Math.round((existing.planned_quantity + normalizedPlanned) * 1000) / 1000;
      } else {
        aggMap.set(ing.ingredient_id, {
          ingredient_id: ing.ingredient_id,
          ingredient_name: invItem?.name || ing.ingredient_name,
          planned_quantity: Math.round(normalizedPlanned * 1000) / 1000,
          unit: targetUnit,
          custom_unit_label: invItem?.custom_unit_label,
          current_stock_snapshot: invItem?.current_stock ?? 0,
        });
      }
    }
  }

  const items: KitchenUsageReportItem[] = Array.from(aggMap.values()).map((entry) => {
    const edit = existingEdits[entry.ingredient_id];
    const actualQty =
      edit && Number.isFinite(edit.actual_quantity) && edit.actual_quantity >= 0
        ? Math.round(edit.actual_quantity * 1000) / 1000
        : entry.planned_quantity;
    const variance = computeUsageVariance(entry.planned_quantity, actualQty);
    return {
      ingredient_id: entry.ingredient_id,
      ingredient_name: entry.ingredient_name,
      planned_quantity: entry.planned_quantity,
      actual_quantity: actualQty,
      unit: entry.unit,
      custom_unit_label: entry.custom_unit_label,
      variance_quantity: variance.variance_quantity,
      variance_status: variance.variance_status,
      reason: edit?.reason?.trim() || undefined,
      current_stock_snapshot: entry.current_stock_snapshot,
    };
  });

  items.sort((a, b) => a.ingredient_name.localeCompare(b.ingredient_name, 'uz'));

  return { dishSummaries, items };
}

/**
 * Manager tasdiqlagandan keyin hisobot bo'yicha ombor qoldig'ini faqat 1 marta (idempotent) kamaytirish
 */
export function applyUsageReportDeductionToInventory(
  inventory: InventoryItem[],
  report: KitchenUsageReport
): {
  applied: boolean;
  reason?: string;
  updatedInventory: InventoryItem[];
  deductedItemsCount: number;
} {
  if (report.is_stock_deducted || report.status === 'approved') {
    return {
      applied: false,
      reason: 'Ushbu sarf hisoboti allaqachon tasdiqlangan va ombordan chiqarilgan.',
      updatedInventory: inventory,
      deductedItemsCount: 0,
    };
  }

  const deductionMap = new Map<string, number>();
  for (const item of report.items) {
    if (item.actual_quantity > 0) {
      deductionMap.set(
        item.ingredient_id,
        (deductionMap.get(item.ingredient_id) || 0) + item.actual_quantity
      );
    }
  }

  let deductedItemsCount = 0;
  const updatedInventory = inventory.map((inv) => {
    const qtyToDeduct = deductionMap.get(inv.id);
    if (!qtyToDeduct || qtyToDeduct <= 0) return inv;
    deductedItemsCount += 1;
    const nextStock = Math.max(0, Math.round((inv.current_stock - qtyToDeduct) * 1000) / 1000);
    return {
      ...inv,
      current_stock: nextStock,
    };
  });

  return {
    applied: true,
    updatedInventory,
    deductedItemsCount,
  };
}

/**
 * Telegram/Instagram yoki telefon xabaridan buyurtma matnini ajratib oluvchi aqlli qoidalar
 */
export function parseClientMessageToDraft(rawText: string): {
  clientName?: string;
  phone?: string;
  portions?: number;
  deliveryDate?: string;
  detectedDishes: string[];
} {
  const result: {
    clientName?: string;
    phone?: string;
    portions?: number;
    deliveryDate?: string;
    detectedDishes: string[];
  } = {
    detectedDishes: []
  };

  if (!rawText) return result;

  // Telefon raqamini qidirish (+998...)
  const phoneRegex = /(?:\+998|998)?[\s-]?(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/;
  const phoneMatch = rawText.match(phoneRegex);
  if (phoneMatch) {
    result.phone = `+998 ${phoneMatch[1]} ${phoneMatch[2]}-${phoneMatch[3]}-${phoneMatch[4]}`;
  }

  // Porsiya sonini topish (masalan "50 kishiga", "100 porsiya", "30 ta")
  const portionRegex = /(\d+)\s*(?:kishilik|kishiga|porsiya|ta\s+osh|ta)/i;
  const portionMatch = rawText.match(portionRegex);
  if (portionMatch) {
    result.portions = parseInt(portionMatch[1], 10);
  }

  // Taom nomlarini aniqlash
  const lower = rawText.toLowerCase();
  if (lower.includes('osh') || lower.includes('palov')) result.detectedDishes.push('Toshkent To‘y Oshi');
  if (lower.includes('norin')) result.detectedDishes.push('An’anaviy Norin');
  if (lower.includes('kabob') || lower.includes('qozon')) result.detectedDishes.push('Qozon Kabob');
  if (lower.includes('salat') || lower.includes('sezar')) result.detectedDishes.push('Sezar Salati');
  if (lower.includes('sho‘rva') || lower.includes('shurva')) result.detectedDishes.push('Tovuqli Sho‘rva');

  return result;
}

// ==============================================================================
// FINAL ERP CHAIN PURE HELPERS (EXPIRY, TOMORROW READINESS, FINANCE, AI ALERTS)
// ==============================================================================

export type InventoryExpiryLevel = 'expired' | 'critical_soon' | 'warning_soon' | 'fresh' | 'none';

export interface InventoryExpiryEvaluation {
  status: InventoryExpiryLevel;
  daysRemaining: number | null;
  expiryDate: string | null;
  label: string;
}

function parseDateKeyUtcMs(dateKey: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function resolveInventoryExpiryDate(item: Pick<InventoryItem, 'expiry_date' | 'last_received_at' | 'shelf_life_days'>): string | null {
  if (item.expiry_date && /^\d{4}-\d{2}-\d{2}/.test(item.expiry_date)) {
    return item.expiry_date.slice(0, 10);
  }
  if (item.last_received_at && /^\d{4}-\d{2}-\d{2}/.test(item.last_received_at) && item.shelf_life_days && item.shelf_life_days > 0) {
    const startMs = parseDateKeyUtcMs(item.last_received_at.slice(0, 10));
    if (startMs !== null) {
      const expMs = startMs + item.shelf_life_days * 86400000;
      return new Date(expMs).toISOString().slice(0, 10);
    }
  }
  return null;
}

export function evaluateInventoryExpiryStatus(
  item: Pick<InventoryItem, 'expiry_date' | 'last_received_at' | 'shelf_life_days' | 'current_stock'>,
  referenceDateKey: string = getTashkentDateKey()
): InventoryExpiryEvaluation {
  const expiryDate = resolveInventoryExpiryDate(item);
  if (!expiryDate) {
    return { status: 'none', daysRemaining: null, expiryDate: null, label: 'Kiritilmagan' };
  }
  const refMs = parseDateKeyUtcMs(referenceDateKey.slice(0, 10));
  const expMs = parseDateKeyUtcMs(expiryDate);
  if (refMs === null || expMs === null) {
    return { status: 'none', daysRemaining: null, expiryDate: null, label: 'Kiritilmagan' };
  }
  const daysRemaining = Math.round((expMs - refMs) / 86400000);
  if (daysRemaining < 0) {
    return {
      status: 'expired',
      daysRemaining,
      expiryDate,
      label: `Muddati o‘tgan (${Math.abs(daysRemaining)} kun)`,
    };
  }
  if (daysRemaining <= 2) {
    return {
      status: 'critical_soon',
      daysRemaining,
      expiryDate,
      label: daysRemaining === 0 ? 'Bugun tugaydi! Tezroq ishlating' : `Tezroq ishlating (${daysRemaining} kun)`,
    };
  }
  if (daysRemaining <= 7) {
    return {
      status: 'warning_soon',
      daysRemaining,
      expiryDate,
      label: `Yaqinlashmoqda (${daysRemaining} kun)`,
    };
  }
  return {
    status: 'fresh',
    daysRemaining,
    expiryDate,
    label: `Yaroqli (${daysRemaining} kun)`,
  };
}

export interface ExpiringInventoryAlertItem {
  item: InventoryItem;
  evaluation: InventoryExpiryEvaluation;
}

export function getExpiringInventoryAlerts(
  inventory: InventoryItem[],
  referenceDateKey: string = getTashkentDateKey()
): ExpiringInventoryAlertItem[] {
  const alerts: ExpiringInventoryAlertItem[] = [];
  for (const item of inventory) {
    if ((item.current_stock || 0) <= 0) continue;
    const evaluation = evaluateInventoryExpiryStatus(item, referenceDateKey);
    if (evaluation.status === 'expired' || evaluation.status === 'critical_soon' || evaluation.status === 'warning_soon') {
      alerts.push({ item, evaluation });
    }
  }
  alerts.sort((a, b) => (a.evaluation.daysRemaining ?? 999) - (b.evaluation.daysRemaining ?? 999));
  return alerts;
}

export function calculateUsageReportCogs(
  items: KitchenUsageReportItem[],
  inventory: InventoryItem[]
): number {
  const invMap = new Map(inventory.map((i) => [i.id, i]));
  let total = 0;
  for (const item of items) {
    if (!item.actual_quantity || item.actual_quantity <= 0) continue;
    const inv = invMap.get(item.ingredient_id);
    if (!inv || !inv.avg_purchase_price) continue;
    const normalizedQty = convertUnit(item.actual_quantity, item.unit, inv.unit, {
      pack_size: inv.pack_size,
      pack_unit: inv.pack_unit,
    });
    total += normalizedQty * inv.avg_purchase_price;
  }
  return Math.round(total);
}

export interface TomorrowIngredientReadiness {
  ingredient_id: string;
  name: string;
  unit: MeasurementUnit;
  current_stock: number;
  needed_quantity: number;
  remaining_after: number;
  deficit_quantity: number;
  status: 'sufficient' | 'low' | 'critical';
}

export function computeTomorrowInventoryReadiness(
  forecast: ProductionForecast | null | undefined,
  recipes: Record<string, Recipe>,
  inventory: InventoryItem[],
  dishes?: Dish[]
): TomorrowIngredientReadiness[] {
  const invMap = new Map(inventory.map((i) => [i.id, i]));
  const dishMap = new Map((dishes || []).map((d) => [d.id, d]));
  const neededMap = new Map<string, number>();

  if (forecast?.planned_dishes) {
    for (const pd of forecast.planned_dishes) {
      const qtyPortions = pd.chef_adjusted_portions || (pd.confirmed_order_portions + pd.ai_predicted_extra_portions) || 0;
      if (qtyPortions <= 0) continue;
      const dish = dishMap.get(pd.dish_id);
      const recipe =
        (dish && recipes[dish.recipe_id]) ||
        recipes[pd.dish_id] ||
        Object.values(recipes).find((r) => r.dish_id === pd.dish_id);
      if (!recipe || recipe.base_portions <= 0) continue;

      for (const ing of recipe.ingredients) {
        const inv = invMap.get(ing.ingredient_id);
        const targetUnit = inv ? inv.unit : ing.unit;
        const rawNeeded = calculateIngredientUsage(ing.gross_quantity, recipe.base_portions, qtyPortions);
        const normNeeded = convertUnit(rawNeeded, ing.unit, targetUnit, {
          pack_size: inv?.pack_size,
          pack_unit: inv?.pack_unit,
        });
        neededMap.set(ing.ingredient_id, (neededMap.get(ing.ingredient_id) || 0) + normNeeded);
      }
    }
  }

  const results: TomorrowIngredientReadiness[] = [];
  for (const inv of inventory) {
    const needed = Math.round((neededMap.get(inv.id) || 0) * 100) / 100;
    const stock = Math.round((inv.current_stock || 0) * 100) / 100;
    const remainingAfter = Math.round((stock - needed) * 100) / 100;
    const deficit = needed > stock ? Math.round((needed - stock) * 100) / 100 : 0;

    let status: 'sufficient' | 'low' | 'critical' = 'sufficient';
    if (deficit > 0) {
      status = 'critical';
    } else if (stock <= 0 || remainingAfter < inv.min_stock_alert || (needed > 0 && remainingAfter < needed * 0.25)) {
      status = 'low';
    }

    if (needed > 0 || status !== 'sufficient') {
      results.push({
        ingredient_id: inv.id,
        name: inv.name,
        unit: inv.unit,
        current_stock: stock,
        needed_quantity: needed,
        remaining_after: remainingAfter,
        deficit_quantity: deficit,
        status,
      });
    }
  }

  const rank: Record<'critical' | 'low' | 'sufficient', number> = { critical: 0, low: 1, sufficient: 2 };
  results.sort((a, b) => rank[a.status] - rank[b.status] || b.deficit_quantity - a.deficit_quantity);
  return results;
}

export function resolveGroupOrderPaymentStatus(order: Pick<GroupOrder, 'paymentStatus' | 'isDebt' | 'debtSettled'>): OrderPaymentStatus {
  if (order.paymentStatus) {
    return order.paymentStatus;
  }
  if (order.isDebt && !order.debtSettled) {
    return 'debt';
  }
  if (order.isDebt && order.debtSettled) {
    return 'paid_cash';
  }
  return 'pending';
}

export function resolveGroupOrderEffectiveAmount(order: Pick<GroupOrder, 'paidAmount' | 'debtAmount' | 'totalAmount'>): number {
  if (typeof order.paidAmount === 'number' && order.paidAmount > 0) {
    return order.paidAmount;
  }
  if (typeof order.debtAmount === 'number' && order.debtAmount > 0) {
    return order.debtAmount;
  }
  return order.totalAmount || 0;
}

export interface FinanceKpiSummary {
  collectedCash: number;
  collectedCard: number;
  collectedBank: number;
  collectedTotal: number;
  expectedPendingIncome: number;
  activeDebtTotal: number;
  pendingOrdersCount: number;
  debtOrdersCount: number;
  purchaseExpense: number;
  operationalExpense: number;
  totalExpense: number;
  approvedUsageCogs: number;
  netCollectedProfit: number;
  projectedProfitWithReceivables: number;
}

export function computeFinanceKpiSummary(params: {
  transactions: CashTransaction[];
  groupOrders: GroupOrder[];
  orders?: Order[];
  kitchenUsageReports?: KitchenUsageReport[];
  inventory?: InventoryItem[];
}): FinanceKpiSummary {
  const { transactions, groupOrders, orders = [], kitchenUsageReports = [], inventory = [] } = params;

  let collectedCash = 0;
  let collectedCard = 0;
  let collectedBank = 0;
  let purchaseExpense = 0;
  let operationalExpense = 0;

  const syncedOrderIds = new Set<string>();

  for (const tx of transactions) {
    if (tx.reference_id) {
      syncedOrderIds.add(tx.reference_id);
    }
    if (tx.id?.startsWith('tx_tg_')) {
      syncedOrderIds.add(tx.id.replace(/^tx_tg_/, ''));
    }

    const isIncome =
      tx.type === 'order_income' ||
      tx.type === 'debt_collection' ||
      tx.category === 'savdo' ||
      tx.category === 'debt_collection' ||
      tx.category === 'custom_income';

    if (isIncome) {
      if (tx.payment_method === 'card') collectedCard += tx.amount;
      else if (tx.payment_method === 'bank_transfer') collectedBank += tx.amount;
      else collectedCash += tx.amount;
    } else if (tx.type === 'purchase_expense' || tx.category === 'zakup') {
      purchaseExpense += tx.amount;
    } else {
      operationalExpense += tx.amount;
    }
  }

  let expectedPendingIncome = 0;
  let activeDebtTotal = 0;
  let pendingOrdersCount = 0;
  let debtOrdersCount = 0;

  for (const gOrder of groupOrders) {
    if (gOrder.status === 'cancelled') continue;
    const status = resolveGroupOrderPaymentStatus(gOrder);
    const amt = resolveGroupOrderEffectiveAmount(gOrder);

    if (status === 'paid_cash') {
      if (!syncedOrderIds.has(gOrder.id)) {
        collectedCash += amt;
      }
    } else if (status === 'paid_card') {
      if (!syncedOrderIds.has(gOrder.id)) {
        collectedCard += amt;
      }
    } else if (status === 'debt') {
      activeDebtTotal += gOrder.debtAmount && gOrder.debtAmount > 0 ? gOrder.debtAmount : amt;
      debtOrdersCount += 1;
    } else {
      // pending ('kutilmoqda')
      expectedPendingIncome += amt;
      pendingOrdersCount += 1;
    }
  }

  for (const cOrder of orders) {
    if (cOrder.status === 'cancelled') continue;
    if (cOrder.payment.debt_amount > 0 && cOrder.payment.status !== 'paid') {
      activeDebtTotal += cOrder.payment.debt_amount;
    } else if (cOrder.payment.status === 'unpaid') {
      expectedPendingIncome += cOrder.final_amount;
    }
  }

  let approvedUsageCogs = 0;
  for (const rep of kitchenUsageReports) {
    if (rep.status === 'approved' || rep.is_stock_deducted) {
      approvedUsageCogs +=
        typeof rep.total_cogs_cost === 'number' && rep.total_cogs_cost > 0
          ? rep.total_cogs_cost
          : calculateUsageReportCogs(rep.items || [], inventory);
    }
  }

  const collectedTotal = collectedCash + collectedCard + collectedBank;
  const totalExpense = purchaseExpense + operationalExpense;
  const netCollectedProfit = collectedTotal - totalExpense;
  const projectedProfitWithReceivables = netCollectedProfit + expectedPendingIncome + activeDebtTotal;

  return {
    collectedCash,
    collectedCard,
    collectedBank,
    collectedTotal,
    expectedPendingIncome,
    activeDebtTotal,
    pendingOrdersCount,
    debtOrdersCount,
    purchaseExpense,
    operationalExpense,
    totalExpense,
    approvedUsageCogs,
    netCollectedProfit,
    projectedProfitWithReceivables,
  };
}

export interface ErpChainAlert {
  id: string;
  targetRole: 'admin' | 'head_chef' | 'manager';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  actionTab?: string;
}

export function buildErpChainAlerts(params: {
  dateKey: string;
  lastKollektivMenu?: ParsedDailyMenuResult | null;
  groupOrders: GroupOrder[];
  inventory: InventoryItem[];
  usageReports: KitchenUsageReport[];
  forecast?: ProductionForecast | null;
  recipes: Record<string, Recipe>;
  dishes: Dish[];
}): ErpChainAlert[] {
  const { dateKey, lastKollektivMenu, groupOrders, inventory, usageReports, forecast, recipes, dishes } = params;
  const alerts: ErpChainAlert[] = [];

  // 1. Admin Chain checks
  if (!lastKollektivMenu) {
    alerts.push({
      id: 'alert_admin_menu_missing',
      targetRole: 'admin',
      severity: 'warning',
      title: 'Bugungi Kollektiv menyusi kiritilmagan',
      description: 'Admin Telegram bot yoki Mini App «Menyu» bo‘limidan kunlik Setli/Bittali sonini kiritishi kerak.',
      actionTab: 'telegram_app',
    });
  } else if (lastKollektivMenu.discrepancies?.length > 0) {
    alerts.push({
      id: 'alert_admin_menu_mismatch',
      targetRole: 'admin',
      severity: 'critical',
      title: `Menyuda ${lastKollektivMenu.discrepancies.length} ta arifmetik farq bor`,
      description: 'Setli + Bittali == Itogo tengligi buzilgan. Mini App menyusini tekshiring.',
      actionTab: 'telegram_app',
    });
  }

  const pendingOrders = groupOrders.filter(
    (o) => o.status !== 'cancelled' && resolveGroupOrderPaymentStatus(o) === 'pending'
  );
  if (pendingOrders.length > 0) {
    alerts.push({
      id: 'alert_admin_pending_payments',
      targetRole: 'admin',
      severity: 'info',
      title: `${pendingOrders.length} ta zakaz to‘lov holati tasdiqlanmagan`,
      description: 'Admin Mini App «Hisob & To‘lov» bo‘limida Naqt, Karta, Qarz yoki Kutilmoqda statusini belgilashi lozim.',
      actionTab: 'finance',
    });
  }

  // 2. Oshpaz Chain checks
  const expiring = getExpiringInventoryAlerts(inventory, dateKey);
  const criticalExpiring = expiring.filter((e) => e.evaluation.status === 'expired' || e.evaluation.status === 'critical_soon');
  if (criticalExpiring.length > 0) {
    const names = criticalExpiring.slice(0, 3).map((e) => e.item.name).join(', ');
    alerts.push({
      id: 'alert_chef_expiring_stock',
      targetRole: 'head_chef',
      severity: 'critical',
      title: `Muddati tugayotgan mahsulotlar (${criticalExpiring.length} ta)`,
      description: `${names} — FIFO tartibida tezroq taomga ishlating yoki holatini yangilang!`,
      actionTab: 'inventory',
    });
  }

  const todayUsage = usageReports.find((r) => r.date === dateKey);
  if (!todayUsage) {
    alerts.push({
      id: 'alert_chef_usage_missing',
      targetRole: 'head_chef',
      severity: 'warning',
      title: 'Kun yakuni sarf hisoboti topshirilmagan',
      description: 'Oshpaz ish yakunida porsiyalar va qo‘shimcha mahsulotlar (tuz, yog‘, idish...) sarfini yuborishi kerak.',
      actionTab: 'bom_report',
    });
  } else if (todayUsage.status === 'returned') {
    alerts.push({
      id: 'alert_chef_usage_returned',
      targetRole: 'head_chef',
      severity: 'critical',
      title: 'Sarf hisoboti Manager tomonidan qaytarilgan',
      description: todayUsage.manager_comment || 'Miqdorlarni qayta tekshirib tasdiqlashga yuboring.',
      actionTab: 'bom_report',
    });
  }

  const dishesWithoutRecipe = dishes.filter((d) => {
    const rec = recipes[d.recipe_id] || Object.values(recipes).find((r) => r.dish_id === d.id);
    return d.is_active && (!rec || rec.ingredients.length === 0);
  });
  if (dishesWithoutRecipe.length > 0) {
    alerts.push({
      id: 'alert_chef_missing_techcard',
      targetRole: 'head_chef',
      severity: 'info',
      title: `${dishesWithoutRecipe.length} ta taomda texkarta to‘liq emas`,
      description: `${dishesWithoutRecipe.slice(0, 2).map((d) => d.name).join(', ')} uchun retsept va idish sarfini kiriting.`,
      actionTab: 'menu',
    });
  }

  // 3. Manager Chain checks
  const pendingApprovals = usageReports.filter((r) => r.status === 'pending_approval');
  if (pendingApprovals.length > 0) {
    alerts.push({
      id: 'alert_manager_usage_approval',
      targetRole: 'manager',
      severity: 'warning',
      title: `${pendingApprovals.length} ta Oshpaz sarf hisoboti tasdiqlashni kutmoqda`,
      description: 'Tasdiqlanganda ombor qoldig‘i avtomatik chiqariladi va tannarx kassaga yoziladi.',
      actionTab: 'inventory',
    });
  }

  const tomorrowReadiness = computeTomorrowInventoryReadiness(forecast, recipes, inventory, dishes);
  const shortages = tomorrowReadiness.filter((r) => r.status === 'critical' && r.deficit_quantity > 0);
  if (shortages.length > 0) {
    alerts.push({
      id: 'alert_manager_tomorrow_shortage',
      targetRole: 'manager',
      severity: 'critical',
      title: `Ertangi kun uchun ${shortages.length} ta mahsulot yetishmaydi`,
      description: `${shortages.slice(0, 3).map((s) => `${s.name} (-${s.deficit_quantity} ${formatMeasurementUnit(s.unit)})`).join(', ')}`,
      actionTab: 'ai_forecast',
    });
  }

  return alerts;
}

// ==============================================================================
// MANAGER KUNLIK HISOBOT (SANA TANLASH ORQALI: SOTUV, HARAJAT, SARF, QOLDIQ)
// ==============================================================================

/**
 * Turli formatdagi vaqt belgilaridan Asia/Tashkent YYYY-MM-DD sanasini ajratib oladi.
 */
export function extractTashkentDateKeyFromTimestamp(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Aniq sana ko'rinishida ("2026-12-08")
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // ISO timestamp bilan timezone offset ("Z" yoki "+05:00" / "-05:00") -> Tashkentga o'tkazamiz
  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (!Number.isNaN(ms)) {
      return getTashkentDateKey(new Date(ms));
    }
  }

  // Lokal "YYYY-MM-DD HH:mm" yoki "YYYY-MM-DDTHH:mm"
  const prefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (prefixMatch) {
    return prefixMatch[1];
  }

  const parsedMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedMs)) {
    return getTashkentDateKey(new Date(parsedMs));
  }
  return null;
}

export interface DailyDishStockRow {
  foodId: string;
  foodName: string;
  plannedTotal: number;
  setPlanned: number;
  singlePlanned: number;
  soldTotal: number;
  setSold: number;
  singleSold: number;
  ishonchGiven: number;
  mahallaGiven: number;
  lavkaGiven: number;
  replateNeeded: number;
  remainingTotal: number;
  setRemaining: number;
  singleRemaining: number;
  revenueEstimate: number;
}

export interface DailyManagerReport {
  dateKey: string;
  sales: {
    totalOrdersCount: number;
    groupOrdersCount: number;
    corporateOrdersCount: number;
    osiyoOrdersCount: number;
    ishonchOrdersCount: number;
    soldPortionsFromOrders: number;
    soldPortionsFromKitchen: number;
    totalSoldPortions: number;
    channelPortions: {
      chaka_savdo: number;
      lavka: number;
      mahalla: number;
      ishonch: number;
      corporate: number;
    };
    collectedCash: number;
    collectedCard: number;
    collectedBank: number;
    collectedTotal: number;
    expectedPendingIncome: number;
    activeDebtTotal: number;
    totalOrderedValue: number;
    groupOrders: GroupOrder[];
    corporateOrders: Order[];
  };
  expenses: {
    purchaseExpense: number;
    operationalExpense: number;
    totalExpense: number;
    transactions: CashTransaction[];
  };
  usage: {
    reportStatus: 'none' | 'draft' | 'pending_approval' | 'approved' | 'returned';
    report: KitchenUsageReport | null;
    itemsCount: number;
    dishesProducedCount: number;
    totalCogsCost: number;
    items: KitchenUsageReportItem[];
  };
  remaining: {
    totalPlannedCooked: number;
    totalSoldOrDispatched: number;
    totalKitchenRemaining: number;
    totalPeresipka: number;
    netCashProfit: number;
    netAfterUsageCogs: number;
    dishRows: DailyDishStockRow[];
  };
}

export function computeDailyManagerReport(params: {
  dateKey: string;
  transactions: CashTransaction[];
  groupOrders: GroupOrder[];
  orders?: Order[];
  kitchenUsageReports?: KitchenUsageReport[];
  inventory?: InventoryItem[];
  dayFoods?: FoodCalculatorItem[];
  dayPlanGroupOrders?: GroupOrder[];
}): DailyManagerReport {
  const {
    dateKey,
    transactions,
    groupOrders,
    orders = [],
    kitchenUsageReports = [],
    inventory = [],
    dayFoods = [],
    dayPlanGroupOrders = [],
  } = params;

  // 1. Tanlangan sanaga tegishli guruh va korporativ buyurtmalarni birlashtiramiz (dublikatsiz)
  const mergedGroupMap = new Map<string, GroupOrder>();
  for (const g of dayPlanGroupOrders) {
    if (g && g.id) {
      mergedGroupMap.set(g.id, g);
    }
  }
  for (const g of groupOrders) {
    if (!g || !g.id) continue;
    const gDate = extractTashkentDateKeyFromTimestamp(g.createdAt);
    if (gDate === dateKey || mergedGroupMap.has(g.id)) {
      mergedGroupMap.set(g.id, g);
    }
  }

  const dayGroupOrders = Array.from(mergedGroupMap.values()).filter((o) => {
    if (o.status === 'cancelled') return false;
    if (!o.createdAt) return true;
    const dKey = extractTashkentDateKeyFromTimestamp(o.createdAt);
    return dKey === dateKey || dayPlanGroupOrders.some((p) => p.id === o.id);
  });

  const dayCorporateOrders = orders.filter((o) => {
    if (o.status === 'cancelled') return false;
    const dKey = o.event_date || extractTashkentDateKeyFromTimestamp(o.created_at);
    return dKey === dateKey;
  });

  // 2. Tanlangan sanadagi kassa tranzaksiyalari (Kirim va Harajat)
  const dayTransactions = transactions.filter(
    (tx) => extractTashkentDateKeyFromTimestamp(tx.timestamp) === dateKey
  );

  const dayKpi = computeFinanceKpiSummary({
    transactions: dayTransactions,
    groupOrders: dayGroupOrders,
    orders: dayCorporateOrders,
    kitchenUsageReports: [],
    inventory,
  });

  const expenseTransactions = dayTransactions.filter((tx) => {
    const isIncome =
      tx.type === 'order_income' ||
      tx.type === 'debt_collection' ||
      tx.category === 'savdo' ||
      tx.category === 'debt_collection' ||
      tx.category === 'custom_income';
    return !isIncome;
  });

  // 3. Kanallar va filiallar kesimida sotuv
  const channelPortions = {
    chaka_savdo: 0,
    lavka: 0,
    mahalla: 0,
    ishonch: 0,
    corporate: 0,
  };

  let osiyoOrdersCount = 0;
  let ishonchOrdersCount = 0;
  let groupSoldPortions = 0;
  let totalOrderedValue = 0;

  for (const gOrd of dayGroupOrders) {
    const qty = gOrd.totalQuantity || 0;
    groupSoldPortions += qty;
    totalOrderedValue += gOrd.totalAmount || 0;

    if (gOrd.branch === 'ishonch' || gOrd.channel === 'ishonch') {
      ishonchOrdersCount += 1;
      channelPortions.ishonch += qty;
    } else {
      osiyoOrdersCount += 1;
      if (gOrd.channel === 'lavka') channelPortions.lavka += qty;
      else if (gOrd.channel === 'mahalla') channelPortions.mahalla += qty;
      else channelPortions.chaka_savdo += qty;
    }
  }

  let corporatePortions = 0;
  for (const cOrd of dayCorporateOrders) {
    corporatePortions += cOrd.total_portions || 0;
    totalOrderedValue += cOrd.final_amount || 0;
    channelPortions.corporate += cOrd.total_portions || 0;
  }

  // 4. Oshxona sarfi hisoboti (BOM Usage Report)
  const dayUsageReport = kitchenUsageReports.find((r) => r.date === dateKey) || null;
  const usageItems = dayUsageReport?.items || [];
  const totalCogsCost = dayUsageReport
    ? typeof dayUsageReport.total_cogs_cost === 'number' && dayUsageReport.total_cogs_cost > 0
      ? dayUsageReport.total_cogs_cost
      : calculateUsageReportCogs(usageItems, inventory)
    : 0;

  // 5. Taomlar bo'yicha qoldiq va pishirilgan/sotilgan balans (Setli / Bittali)
  const dishRows: DailyDishStockRow[] = [];
  if (dayFoods.length > 0) {
    for (const f of dayFoods) {
      const setPlanned = (f.set_planned_count || 0) + (f.set_excess_count || 0);
      const singlePlanned = (f.single_planned_count || 0) + (f.single_excess_count || 0);
      const plannedTotal = calculateTotalCooked(f);
      const soldTotal = calculateDispatchedOrSold(f);
      const remainingTotal = calculateMainKitchenRemainingStock(f);
      const branchSold =
        (f.ishonch_given_count || 0) + (f.mahalla_given_count || 0) + (f.lavka_given_count || 0);
      const revenueEstimate =
        (f.set_sold_count || 0) * (f.unit_price_set || 0) +
        ((f.single_sold_count || 0) + branchSold) * (f.unit_price_single || 0);

      dishRows.push({
        foodId: f.id,
        foodName: f.food_name,
        plannedTotal,
        setPlanned,
        singlePlanned,
        soldTotal,
        setSold: f.set_sold_count || 0,
        singleSold: f.single_sold_count || 0,
        ishonchGiven: f.ishonch_given_count || 0,
        mahallaGiven: f.mahalla_given_count || 0,
        lavkaGiven: f.lavka_given_count || 0,
        replateNeeded: (f.replate_needed || 0) + (f.replate_to_set || 0),
        remainingTotal,
        setRemaining: calculateSetRemainingBalance(f),
        singleRemaining: calculateBitaliRemainingBalance(f),
        revenueEstimate,
      });
    }
  } else if (dayGroupOrders.length > 0) {
    // Menyu kiritilmagan kunda zakazlar bo'lsa, manfiy qoldiqni ko'rsatamiz
    const fallbackMap = new Map<string, DailyDishStockRow>();
    for (const gOrd of dayGroupOrders) {
      const ch = gOrd.channel || (gOrd.branch === 'ishonch' ? 'ishonch' : 'chaka_savdo');
      for (const it of gOrd.items || []) {
        const key = it.foodId || it.foodName.toLowerCase();
        const existing = fallbackMap.get(key) || {
          foodId: it.foodId || key,
          foodName: it.foodName,
          plannedTotal: 0,
          setPlanned: 0,
          singlePlanned: 0,
          soldTotal: 0,
          setSold: 0,
          singleSold: 0,
          ishonchGiven: 0,
          mahallaGiven: 0,
          lavkaGiven: 0,
          replateNeeded: 0,
          remainingTotal: 0,
          setRemaining: 0,
          singleRemaining: 0,
          revenueEstimate: 0,
        };
        existing.soldTotal += it.quantity;
        existing.remainingTotal -= it.quantity;
        existing.revenueEstimate += it.totalPrice || 0;
        if (it.containerType === 'set') {
          existing.setSold += it.quantity;
          existing.setRemaining -= it.quantity;
        } else {
          if (ch === 'ishonch') existing.ishonchGiven += it.quantity;
          else if (ch === 'mahalla') existing.mahallaGiven += it.quantity;
          else if (ch === 'lavka') existing.lavkaGiven += it.quantity;
          else existing.singleSold += it.quantity;
          existing.singleRemaining -= it.quantity;
        }
        fallbackMap.set(key, existing);
      }
    }
    dishRows.push(...Array.from(fallbackMap.values()));
  }

  const totalPlannedCooked = dishRows.reduce((s, r) => s + r.plannedTotal, 0);
  const soldPortionsFromKitchen = dishRows.reduce((s, r) => s + r.soldTotal, 0);
  const totalKitchenRemaining = dishRows.reduce((s, r) => s + r.remainingTotal, 0);
  const totalPeresipka = dishRows.reduce((s, r) => s + r.replateNeeded, 0);
  const soldPortionsFromOrders = groupSoldPortions + corporatePortions;
  const totalSoldPortions = Math.max(soldPortionsFromKitchen, groupSoldPortions) + corporatePortions;

  const netCashProfit = dayKpi.collectedTotal - dayKpi.totalExpense;
  const netAfterUsageCogs = netCashProfit - totalCogsCost;

  return {
    dateKey,
    sales: {
      totalOrdersCount: dayGroupOrders.length + dayCorporateOrders.length,
      groupOrdersCount: dayGroupOrders.length,
      corporateOrdersCount: dayCorporateOrders.length,
      osiyoOrdersCount,
      ishonchOrdersCount,
      soldPortionsFromOrders,
      soldPortionsFromKitchen,
      totalSoldPortions,
      channelPortions,
      collectedCash: dayKpi.collectedCash,
      collectedCard: dayKpi.collectedCard,
      collectedBank: dayKpi.collectedBank,
      collectedTotal: dayKpi.collectedTotal,
      expectedPendingIncome: dayKpi.expectedPendingIncome,
      activeDebtTotal: dayKpi.activeDebtTotal,
      totalOrderedValue,
      groupOrders: dayGroupOrders,
      corporateOrders: dayCorporateOrders,
    },
    expenses: {
      purchaseExpense: dayKpi.purchaseExpense,
      operationalExpense: dayKpi.operationalExpense,
      totalExpense: dayKpi.totalExpense,
      transactions: expenseTransactions,
    },
    usage: {
      reportStatus: dayUsageReport ? dayUsageReport.status : 'none',
      report: dayUsageReport,
      itemsCount: usageItems.length,
      dishesProducedCount: dayUsageReport?.dishes_produced?.length || 0,
      totalCogsCost,
      items: usageItems,
    },
    remaining: {
      totalPlannedCooked,
      totalSoldOrDispatched: soldPortionsFromKitchen,
      totalKitchenRemaining,
      totalPeresipka,
      netCashProfit,
      netAfterUsageCogs,
      dishRows,
    },
  };
}
