import { FoodCalculatorItem } from '../types';

/**
 * ==============================================================================
 * 3. MATHEMATICAL FORMULAS & ZERO-SUM BALANCE MODEL
 * ==============================================================================
 */

/**
 * Total Cooked = (Set Planned + Bitali Planned) + (Set Excess + Bitali Excess)
 */
export function calculateTotalCooked(food: FoodCalculatorItem): number {
  return (
    (food.set_planned_count || 0) +
    (food.single_planned_count || 0) +
    (food.set_excess_count || 0) +
    (food.single_excess_count || 0)
  );
}

/**
 * Main Kitchen Dispatched / Sold = Set Sold + Single Sold + Branch Dispatches (Ishonch & Mahalla & Lavka Given)
 */
export function calculateDispatchedOrSold(food: FoodCalculatorItem): number {
  return (
    (food.set_sold_count || 0) +
    (food.single_sold_count || 0) +
    (food.ishonch_given_count || 0) +
    (food.mahalla_given_count || 0) +
    (food.lavka_given_count || 0)
  );
}

/**
 * Main Kitchen Remaining Stock = Total Cooked - Main Kitchen Dispatched / Sold
 */
export function calculateMainKitchenRemainingStock(food: FoodCalculatorItem): number {
  return calculateTotalCooked(food) - calculateDispatchedOrSold(food);
}

/**
 * Set Remaining Balance = (Set Planned + Set Excess + Peresipka Bitali->Set) - Set Sold - Peresipka (Set -> Bitali Converted)
 */
export function calculateSetRemainingBalance(food: FoodCalculatorItem): number {
  if (food.is_bitali_only || food.set_planned_count === 0) {
    return 0;
  }
  return (
    (food.set_planned_count || 0) +
    (food.set_excess_count || 0) +
    (food.replate_to_set || 0) -
    (food.set_sold_count || 0) -
    (food.replate_needed || 0)
  );
}

/**
 * Bitali Remaining Balance = (Bitali Planned + Bitali Excess + Peresipka Set->Bitali) - Bitali Sold - Branch Dispatches - Peresipka (Bitali->Set)
 */
export function calculateBitaliRemainingBalance(food: FoodCalculatorItem): number {
  const branchDispatches =
    (food.ishonch_given_count || 0) +
    (food.mahalla_given_count || 0) +
    (food.lavka_given_count || 0);

  return (
    (food.single_planned_count || 0) +
    (food.single_excess_count || 0) +
    (food.replate_needed || 0) -
    (food.single_sold_count || 0) -
    branchDispatches -
    (food.replate_to_set || 0)
  );
}

/**
 * PERESIPKA (Set ➔ Bitali Auto-Conversion Rule)
 * When Bitali stock runs out (Bitali Balance <= 0) and a sale or branch dispatch requires N Bitali portions:
 * If Set stock is available (Set Balance >= N):
 *   Convert N Set portions into Bitali:
 *   replate_needed = replate_needed + N
 *   If food is Bitali-Only (setPlannedCount == 0), PERESIPKA IS DISABLED.
 */
export function executePeresipka(
  food: FoodCalculatorItem,
  neededBitali: number
): { success: boolean; converted: number; error?: string } {
  if (food.is_bitali_only || food.set_planned_count === 0) {
    return {
      success: false,
      converted: 0,
      error: `"${food.food_name}" faqat bitali taom. Peresipka (Set -> Bitali konversiyasi) taqiqlangan.`,
    };
  }

  const setBalance = calculateSetRemainingBalance(food);
  if (setBalance < neededBitali || neededBitali <= 0) {
    return {
      success: false,
      converted: 0,
      error: `Yetarli Set qoldig'i mavjud emas (Mavjud: ${setBalance} ta, talab: ${neededBitali} ta).`,
    };
  }

  food.replate_needed = (food.replate_needed || 0) + neededBitali;

  return { success: true, converted: neededBitali };
}

/**
 * PERESIPKA (Bitali ➔ Set Auto-Conversion Rule)
 * When Set stock runs out and a Setli order (non-Lavka Osiyo order) arrives while Bittali stock is available:
 * Convert N Bitali portions into Setli (`replate_to_set += N`).
 * Strictly disabled if `food.is_bitali_only` or `set_planned_count === 0`.
 */
export function executePeresipkaToSet(
  food: FoodCalculatorItem,
  neededSet: number
): { success: boolean; converted: number; error?: string } {
  if (food.is_bitali_only || food.set_planned_count === 0) {
    return {
      success: false,
      converted: 0,
      error: `"${food.food_name}" faqat bitali taom. Peresipka taqiqlangan.`,
    };
  }

  const bitaliBalance = calculateBitaliRemainingBalance(food);
  if (bitaliBalance < neededSet || neededSet <= 0) {
    return {
      success: false,
      converted: 0,
      error: `Yetarli Bittali qoldig'i mavjud emas (Mavjud: ${bitaliBalance} ta, talab: ${neededSet} ta).`,
    };
  }

  food.replate_to_set = (food.replate_to_set || 0) + neededSet;

  return { success: true, converted: neededSet };
}

/**
 * BRANCH DISPATCH & RETURN RULE:
 * - Dispatch to Branch (Ishonch / Mahalla / Lavka):
 *   given_count += N
 *   Counts as DISPATCHED/SOLD from Main Kitchen perspective.
 * - Take Back / Return from Branch:
 *   given_count -= N
 *   Reduces dispatched count and RETURNS N portions back to Main Kitchen's Remaining Stock.
 */
export function processBranchTransfer(
  food: FoodCalculatorItem,
  branch: 'ishonch' | 'mahalla' | 'lavka',
  quantity: number // positive = dispatch, negative = return
): { success: boolean; autoPeresipkaCount: number; message: string } {
  let autoPeresipkaCount = 0;

  if (quantity > 0) {
    // Check if enough Bitali is available
    const bitaliBalance = calculateBitaliRemainingBalance(food);
    if (bitaliBalance < quantity) {
      const deficit = quantity - bitaliBalance;
      // Check if peresipka is possible
      if (!food.is_bitali_only && food.set_planned_count > 0) {
        const setBalance = calculateSetRemainingBalance(food);
        if (setBalance >= deficit) {
          executePeresipka(food, deficit);
          autoPeresipkaCount = deficit;
        } else {
          return {
            success: false,
            autoPeresipkaCount: 0,
            message: `Yetarli bitali taom mavjud emas (Bitali: ${bitaliBalance}, Set: ${setBalance}, kerak: ${quantity})`,
          };
        }
      } else {
        return {
          success: false,
          autoPeresipkaCount: 0,
          message: `Faqat bitali taomda qoldiq yetmayapti (Mavjud: ${bitaliBalance}, kerak: ${quantity})`,
        };
      }
    }

    if (branch === 'ishonch') {
      food.ishonch_given_count = (food.ishonch_given_count || 0) + quantity;
    } else if (branch === 'mahalla') {
      food.mahalla_given_count = (food.mahalla_given_count || 0) + quantity;
    } else if (branch === 'lavka') {
      food.lavka_given_count = (food.lavka_given_count || 0) + quantity;
    }

    return {
      success: true,
      autoPeresipkaCount,
      message: `${quantity} ta ${food.food_name} muvaffaqiyatli ${branch.toUpperCase()} filialiga jo'natildi.${
        autoPeresipkaCount > 0 ? ` (${autoPeresipkaCount} ta Setdan Bitaliga peresipka qilindi)` : ''
      }`,
    };
  } else {
    // Return to main kitchen
    const returnQty = Math.abs(quantity);
    if (branch === 'ishonch') {
      food.ishonch_given_count = Math.max(0, (food.ishonch_given_count || 0) - returnQty);
    } else if (branch === 'mahalla') {
      food.mahalla_given_count = Math.max(0, (food.mahalla_given_count || 0) - returnQty);
    } else if (branch === 'lavka') {
      food.lavka_given_count = Math.max(0, (food.lavka_given_count || 0) - returnQty);
    }

    return {
      success: true,
      autoPeresipkaCount: 0,
      message: `${returnQty} ta ${food.food_name} ${branch.toUpperCase()} filialidan Markaziy Oshxonaga qaytarildi.`,
    };
  }
}

/**
 * COUNTER (SANAGICH) Real-Time Matching:
 * - If Counted == Admin Planned -> "TO'G'RI CHIQDI ✓"
 * - If Counted > Admin Planned -> "OSHIQCHA: +N"
 * - If Counted < Admin Planned -> "KUTILMOQDA: -N"
 */
export function getCounterMatchingStatus(
  counted: number,
  planned: number
): {
  status: 'exact' | 'excess' | 'pending';
  badge: string;
  diff: number;
  colorClass: string;
} {
  const diff = counted - planned;
  if (diff === 0) {
    return {
      status: 'exact',
      badge: "TO'G'RI CHIQDI ✓",
      diff: 0,
      colorClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    };
  } else if (diff > 0) {
    return {
      status: 'excess',
      badge: `OSHIQCHA: +${diff}`,
      diff,
      colorClass: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    };
  } else {
    return {
      status: 'pending',
      badge: `KUTILMOQDA: ${diff}`,
      diff,
      colorClass: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    };
  }
}
