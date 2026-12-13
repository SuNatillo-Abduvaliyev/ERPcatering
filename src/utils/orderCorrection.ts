import {
  FoodCalculatorItem,
  GroupOrder,
  GroupOrderItem,
  OrderChannel,
  OrderEditHistoryEntry,
} from '../types';
import {
  calculateBitaliRemainingBalance,
  calculateSetRemainingBalance,
  calculateTotalCooked,
  executePeresipka,
  executePeresipkaToSet,
} from './foodCalculatorMath';
import {
  CANONICAL_FOOD_META,
  matchFoodItem,
  PeresipkaAlertEvent,
  resolveCanonicalFoodId,
  reverseGroupOrderFromFoods,
  ShortageAlertEvent,
} from './groupOrderParser';
import { normalizeFoodName } from './menuParser';
import { getTashkentTimeHHMM } from './tashkentTime';

export interface ManualOrderCorrectionItemInput {
  foodId?: string;
  foodName: string;
  quantity: number;
  containerType: 'set' | 'single';
}

export interface ManualOrderCorrectionInput {
  items: ManualOrderCorrectionItemInput[];
  branch?: 'osiyo' | 'ishonch';
  channel?: OrderChannel;
  groupTitle?: string;
  clientPhone?: string;
  clientUsername?: string;
  targetTime?: string;
  notes?: string;
  editedBy?: string;
}

export interface ManualOrderCorrectionResult {
  success: boolean;
  order: GroupOrder | null;
  peresipkaAlerts: PeresipkaAlertEvent[];
  shortageAlerts: ShortageAlertEvent[];
  error?: string;
}

/**
 * Resolve branch & channel pairing safely:
 * - Ishonchli Taom ALWAYS uses channel='ishonch' and Bittali containers
 * - Lavka / Mahalla belong to Osiyo kitchen and ALWAYS use Bittali containers
 * - Only Osiyo Chaka Savdo allows Setli (unless food.is_bitali_only)
 */
export function normalizeOrderBranchAndChannel(
  requestedBranch: 'osiyo' | 'ishonch' | undefined,
  requestedChannel: OrderChannel | undefined
): { branch: 'osiyo' | 'ishonch'; channel: OrderChannel } {
  if (requestedChannel === 'ishonch' || (requestedBranch === 'ishonch' && requestedChannel !== 'lavka' && requestedChannel !== 'mahalla' && requestedChannel !== 'chaka_savdo')) {
    return { branch: 'ishonch', channel: 'ishonch' };
  }
  const channel: OrderChannel =
    requestedChannel === 'lavka' || requestedChannel === 'mahalla' || requestedChannel === 'chaka_savdo'
      ? requestedChannel
      : 'chaka_savdo';
  return { branch: 'osiyo', channel };
}

/**
 * Pure, atomic order correction helper:
 * 1) Reverses previous order quantities & peresipka from `foods`
 * 2) Resolves & consolidates edited dish rows against `foods`
 * 3) Re-applies deductions, bidirectional auto-peresipka, shortages, totals, and payment sync
 */
export function applyManualOrderCorrection(
  existingOrder: GroupOrder,
  patch: ManualOrderCorrectionInput,
  foods: FoodCalculatorItem[],
  now: Date = new Date()
): ManualOrderCorrectionResult {
  if (existingOrder.status === 'cancelled') {
    return {
      success: false,
      order: null,
      peresipkaAlerts: [],
      shortageAlerts: [],
      error: 'Bekor qilingan zakazni tahrirlab bo‘lmaydi.',
    };
  }

  if (!Array.isArray(patch.items) || patch.items.length === 0) {
    return {
      success: false,
      order: null,
      peresipkaAlerts: [],
      shortageAlerts: [],
      error: 'Kamida 1 ta taom qolishi shart (butunlay bekor qilish uchun "O‘chirish" tugmasidan foydalaning).',
    };
  }

  const sanitizedInputs: Array<{
    foodId?: string;
    foodName: string;
    quantity: number;
    containerType: 'set' | 'single';
  }> = [];

  for (const row of patch.items) {
    const qty = Math.floor(Number(row?.quantity));
    const name = typeof row?.foodName === 'string' ? row.foodName.trim() : '';
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        success: false,
        order: null,
        peresipkaAlerts: [],
        shortageAlerts: [],
        error: 'Har bir taom porsiyasi musbat butun son (kamida 1) bo‘lishi kerak.',
      };
    }
    if (!name && !row?.foodId) {
      return {
        success: false,
        order: null,
        peresipkaAlerts: [],
        shortageAlerts: [],
        error: 'Taom nomi bo‘sh bo‘lishi mumkin emas.',
      };
    }
    sanitizedInputs.push({
      foodId: typeof row.foodId === 'string' && row.foodId.trim() ? row.foodId.trim() : undefined,
      foodName: name,
      quantity: qty,
      containerType: row.containerType === 'set' ? 'set' : 'single',
    });
  }

  const { branch, channel } = normalizeOrderBranchAndChannel(
    patch.branch ?? existingOrder.branch,
    patch.channel ?? existingOrder.channel
  );

  // Step 1: Roll back ONLY the previous version of this order cleanly
  reverseGroupOrderFromFoods(existingOrder, foods);

  // Step 2: Resolve each edited item against `foods` and consolidate duplicates
  const consolidatedMap = new Map<
    string,
    { food: FoodCalculatorItem; quantity: number; containerType: 'set' | 'single' }
  >();

  for (const input of sanitizedInputs) {
    let food =
      (input.foodId ? foods.find((f) => f.id === input.foodId) : undefined) ||
      (input.foodName ? matchFoodItem(input.foodName, foods) : null) ||
      null;

    if (!food) {
      const canonicalId = input.foodName ? resolveCanonicalFoodId(input.foodName) : null;
      if (canonicalId) {
        food = foods.find((f) => f.id === canonicalId) || null;
      }
      if (!food) {
        const meta = canonicalId ? CANONICAL_FOOD_META[canonicalId] : undefined;
        const resolvedId =
          input.foodId ||
          canonicalId ||
          `food_custom_${normalizeFoodName(input.foodName).toLowerCase().replace(/[^a-z0-9\u0400-\u04FF]+/g, '_')}`;
        const resolvedName = meta?.name || normalizeFoodName(input.foodName);
        const isBitaliOnly = meta ? meta.bitaliOnly : input.containerType !== 'set';
        food = {
          id: resolvedId,
          food_name: resolvedName,
          set_planned_count: 0,
          single_planned_count: 0,
          set_excess_count: 0,
          single_excess_count: 0,
          set_sold_count: 0,
          single_sold_count: 0,
          ishonch_given_count: 0,
          mahalla_given_count: 0,
          lavka_given_count: 0,
          replate_needed: 0,
          replate_to_set: 0,
          unit_price_set: 55000,
          unit_price_single: 45000,
          is_bitali_only: isBitaliOnly,
        };
        foods.push(food);
      }
    }

    const canBeSet = branch === 'osiyo' && channel === 'chaka_savdo' && !food.is_bitali_only;
    const containerType: 'set' | 'single' = canBeSet && input.containerType === 'set' ? 'set' : 'single';
    const mapKey = `${food.id}:${containerType}`;

    const existingEntry = consolidatedMap.get(mapKey);
    if (existingEntry) {
      existingEntry.quantity += input.quantity;
    } else {
      consolidatedMap.set(mapKey, { food, quantity: input.quantity, containerType });
    }
  }

  // Step 3: Apply consolidated quantities with bidirectional auto-peresipka + shortage detection
  const nextOrderItems: GroupOrderItem[] = [];
  const peresipkaAlerts: PeresipkaAlertEvent[] = [];
  const shortageAlerts: ShortageAlertEvent[] = [];

  for (const { food, quantity, containerType } of consolidatedMap.values()) {
    let peresipkaSetToBitali = 0;
    let peresipkaBitaliToSet = 0;
    const hasMenuPlanned = calculateTotalCooked(food) > 0;

    if (containerType === 'set') {
      const setBalBefore = calculateSetRemainingBalance(food);
      if (setBalBefore < quantity && !food.is_bitali_only && food.set_planned_count > 0) {
        const deficit = quantity - Math.max(0, setBalBefore);
        const bitaliBal = calculateBitaliRemainingBalance(food);
        if (bitaliBal > 0 && deficit > 0) {
          const toConvert = Math.min(bitaliBal, deficit);
          const conv = executePeresipkaToSet(food, toConvert);
          if (conv.success && conv.converted > 0) {
            peresipkaBitaliToSet = conv.converted;
            peresipkaAlerts.push({
              foodName: food.food_name,
              count: conv.converted,
              direction: 'bitali_to_set',
            });
          }
        }
      }

      food.set_sold_count = (food.set_sold_count || 0) + quantity;
      if (hasMenuPlanned) {
        const setBalAfter = calculateSetRemainingBalance(food);
        if (setBalAfter < 0) {
          shortageAlerts.push({
            foodName: food.food_name,
            missing: Math.abs(setBalAfter),
            container: 'set',
            isBitaliOnly: Boolean(food.is_bitali_only),
          });
        }
      }
    } else {
      const bitaliBalBefore = calculateBitaliRemainingBalance(food);
      if (bitaliBalBefore < quantity && !food.is_bitali_only && food.set_planned_count > 0) {
        const deficit = quantity - Math.max(0, bitaliBalBefore);
        const setBal = calculateSetRemainingBalance(food);
        if (setBal > 0 && deficit > 0) {
          const toConvert = Math.min(setBal, deficit);
          const conv = executePeresipka(food, toConvert);
          if (conv.success && conv.converted > 0) {
            peresipkaSetToBitali = conv.converted;
            peresipkaAlerts.push({
              foodName: food.food_name,
              count: conv.converted,
              direction: 'set_to_bitali',
            });
          }
        }
      }

      if (channel === 'mahalla') {
        food.mahalla_given_count = (food.mahalla_given_count || 0) + quantity;
      } else if (channel === 'lavka') {
        food.lavka_given_count = (food.lavka_given_count || 0) + quantity;
      } else {
        food.single_sold_count = (food.single_sold_count || 0) + quantity;
      }

      if (hasMenuPlanned) {
        const bitaliBalAfter = calculateBitaliRemainingBalance(food);
        if (bitaliBalAfter < 0) {
          shortageAlerts.push({
            foodName: food.food_name,
            missing: Math.abs(bitaliBalAfter),
            container: 'single',
            isBitaliOnly: Boolean(food.is_bitali_only),
          });
        }
      }
    }

    const unitPrice =
      containerType === 'set'
        ? food.unit_price_set || 55000
        : food.unit_price_single || 45000;

    nextOrderItems.push({
      foodId: food.id,
      foodName: food.food_name,
      quantity,
      unitPrice,
      totalPrice: unitPrice * quantity,
      containerType,
      peresipkaApplied: peresipkaSetToBitali > 0 ? peresipkaSetToBitali : undefined,
      peresipkaToSetApplied: peresipkaBitaliToSet > 0 ? peresipkaBitaliToSet : undefined,
    });
  }

  const nowIso = now.toISOString();
  const totalQuantity = nextOrderItems.reduce((s, it) => s + it.quantity, 0);
  const totalAmount = nextOrderItems.reduce((s, it) => s + it.totalPrice, 0);

  const prevHistory: OrderEditHistoryEntry[] =
    Array.isArray(existingOrder.editHistory) && existingOrder.editHistory.length > 0
      ? [...existingOrder.editHistory]
      : [
          {
            timeLabel: existingOrder.createdAt ? getTashkentTimeHHMM(new Date(existingOrder.createdAt)) : getTashkentTimeHHMM(now),
            timestamp: existingOrder.createdAt || nowIso,
            addedItems: existingOrder.items.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
            totalAfter: existingOrder.totalQuantity,
            isInitial: true,
          },
        ];

  prevHistory.push({
    timeLabel: getTashkentTimeHHMM(now),
    timestamp: nowIso,
    addedItems: nextOrderItems.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
    totalAfter: totalQuantity,
    isInitial: false,
    isManualCorrection: true,
    editedBy: patch.editedBy || 'Admin (Mini App)',
  });

  // Sync automatic payment/debt total if it previously tracked order.totalAmount
  const hadMatchedPaidAmount =
    existingOrder.paidAmount === undefined ||
    existingOrder.paidAmount === 0 ||
    existingOrder.paidAmount === existingOrder.totalAmount;

  const nextPaidAmount =
    existingOrder.paymentStatus === 'paid_cash' || existingOrder.paymentStatus === 'paid_card'
      ? hadMatchedPaidAmount
        ? totalAmount
        : existingOrder.paidAmount
      : existingOrder.paidAmount;

  const nextDebtAmount =
    existingOrder.paymentStatus === 'debt' || existingOrder.isDebt
      ? existingOrder.debtAmount === undefined ||
        existingOrder.debtAmount === 0 ||
        existingOrder.debtAmount === existingOrder.totalAmount
        ? totalAmount
        : existingOrder.debtAmount
      : existingOrder.debtAmount;

  const cleanPhone =
    typeof patch.clientPhone === 'string'
      ? patch.clientPhone.trim() || 'Kiritilmagan'
      : existingOrder.clientPhone;
  const cleanUsername =
    typeof patch.clientUsername === 'string'
      ? patch.clientUsername.replace(/^@/, '').trim() || undefined
      : existingOrder.clientUsername;
  const cleanNotes =
    typeof patch.notes === 'string' ? patch.notes.trim() || undefined : existingOrder.notes;
  const cleanTargetTime =
    typeof patch.targetTime === 'string' && patch.targetTime.trim()
      ? patch.targetTime.trim()
      : existingOrder.targetTime;
  const cleanGroupTitle =
    channel === 'lavka'
      ? typeof patch.groupTitle === 'string'
        ? patch.groupTitle.trim() || existingOrder.groupTitle
        : existingOrder.groupTitle
      : channel === 'mahalla'
      ? 'Mahalla Catering'
      : undefined;

  const updatedOrder: GroupOrder = {
    ...existingOrder,
    branch,
    channel,
    groupTitle: cleanGroupTitle,
    clientPhone: cleanPhone,
    clientUsername: cleanUsername,
    targetTime: cleanTargetTime,
    notes: cleanNotes,
    items: nextOrderItems,
    totalQuantity,
    totalAmount,
    paidAmount: nextPaidAmount,
    debtAmount: nextDebtAmount,
    editCount: (existingOrder.editCount || 0) + 1,
    updatedAt: nowIso,
    isManuallyEdited: true,
    editedBy: patch.editedBy || 'Admin (Mini App)',
    editHistory: prevHistory,
  };

  return {
    success: true,
    order: updatedOrder,
    peresipkaAlerts,
    shortageAlerts,
  };
}

/**
 * Pure helper to delete or cancel an erroneous GroupOrder while cleanly restoring food stock.
 * Safe against double-reversal if the order was already cancelled.
 */
export function removeOrCancelGroupOrder(
  existingOrder: GroupOrder,
  foods: FoodCalculatorItem[],
  groupOrders: GroupOrder[],
  mode: 'delete' | 'cancel' = 'delete',
  now: Date = new Date()
): {
  success: boolean;
  deletedOrderId?: string;
  order: GroupOrder;
  groupOrders: GroupOrder[];
} {
  if (existingOrder.status !== 'cancelled') {
    reverseGroupOrderFromFoods(existingOrder, foods);
  }

  if (mode === 'delete') {
    return {
      success: true,
      deletedOrderId: existingOrder.id,
      order: existingOrder,
      groupOrders: groupOrders.filter((o) => o.id !== existingOrder.id),
    };
  }

  const cancelledOrder: GroupOrder = {
    ...existingOrder,
    status: 'cancelled',
    updatedAt: now.toISOString(),
  };

  return {
    success: true,
    order: cancelledOrder,
    groupOrders: groupOrders.map((o) => (o.id === existingOrder.id ? cancelledOrder : o)),
  };
}
