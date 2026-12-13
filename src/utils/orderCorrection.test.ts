import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyManualOrderCorrection,
  removeOrCancelGroupOrder,
  normalizeOrderBranchAndChannel,
} from './orderCorrection';
import {
  processGroupOrderMessage,
  reconcileOrdersOntoFoods,
} from './groupOrderParser';
import {
  calculateBitaliRemainingBalance,
  calculateSetRemainingBalance,
  calculateTotalCooked,
} from './foodCalculatorMath';
import { FoodCalculatorItem, GroupOrder } from '../types';

function makeFoods(): FoodCalculatorItem[] {
  return [
    {
      id: 'food_osh',
      food_name: 'Ош (Плов)',
      set_planned_count: 50,
      single_planned_count: 20,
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
      is_bitali_only: false,
    },
    {
      id: 'food_bifshteks',
      food_name: 'Бифштекс',
      set_planned_count: 25,
      single_planned_count: 15,
      set_excess_count: 0,
      single_excess_count: 0,
      set_sold_count: 0,
      single_sold_count: 0,
      ishonch_given_count: 0,
      mahalla_given_count: 0,
      lavka_given_count: 0,
      replate_needed: 0,
      replate_to_set: 0,
      unit_price_set: 60000,
      unit_price_single: 48000,
      is_bitali_only: false,
    },
    {
      id: 'food_achchiq_osh',
      food_name: 'Аччик ош',
      set_planned_count: 0,
      single_planned_count: 40,
      set_excess_count: 0,
      single_excess_count: 0,
      set_sold_count: 0,
      single_sold_count: 0,
      ishonch_given_count: 0,
      mahalla_given_count: 0,
      lavka_given_count: 0,
      replate_needed: 0,
      replate_to_set: 0,
      unit_price_set: 0,
      unit_price_single: 46000,
      is_bitali_only: true,
    },
  ];
}

test('normalizeOrderBranchAndChannel enforces branch/channel invariants', () => {
  assert.deepEqual(normalizeOrderBranchAndChannel('ishonch', 'ishonch'), {
    branch: 'ishonch',
    channel: 'ishonch',
  });
  assert.deepEqual(normalizeOrderBranchAndChannel('osiyo', 'lavka'), {
    branch: 'osiyo',
    channel: 'lavka',
  });
  assert.deepEqual(normalizeOrderBranchAndChannel('osiyo', 'ishonch'), {
    branch: 'ishonch',
    channel: 'ishonch',
  });
});

test('applyManualOrderCorrection fixes dish quantities, swaps containers, and recalculates zero-sum stock & paidAmount cleanly', () => {
  const foods = makeFoods();
  const intake = processGroupOrderMessage(
    'Zakaz 31 Said\nBifshteks 9\nOsh 5',
    foods,
    'osiyo',
    true
  );
  assert.equal(intake.success, true);
  assert.ok(intake.order);

  // Pretend order was already paid at its initial amount
  const initialOrder: GroupOrder = {
    ...intake.order!,
    paymentStatus: 'paid_cash',
    paidAmount: intake.order!.totalAmount,
  };

  assert.equal(foods[0].set_sold_count, 5); // Osh
  assert.equal(foods[1].set_sold_count, 9); // Bifshteks

  // Admin corrects: Bifshteks from 9 Setli -> 4 Bittali, Osh from 5 Setli -> 6 Setli, adds Achchiq osh 2 (even if 'set' requested, must lock to 'single')
  const corrected = applyManualOrderCorrection(
    initialOrder,
    {
      items: [
        { foodId: 'food_bifshteks', foodName: 'Бифштекс', quantity: 4, containerType: 'single' },
        { foodId: 'food_osh', foodName: 'Ош (Плов)', quantity: 6, containerType: 'set' },
        { foodId: 'food_achchiq_osh', foodName: 'Аччик ош', quantity: 2, containerType: 'set' },
      ],
      branch: 'osiyo',
      channel: 'chaka_savdo',
      notes: 'Admin tuzatdi',
      editedBy: 'Admin',
    },
    foods
  );

  assert.equal(corrected.success, true);
  assert.ok(corrected.order);
  const ord = corrected.order!;

  // Zero-drift stock check
  assert.equal(foods[0].set_sold_count, 6);
  assert.equal(foods[0].single_sold_count, 0);
  assert.equal(foods[1].set_sold_count, 0);
  assert.equal(foods[1].single_sold_count, 4);
  assert.equal(foods[2].single_sold_count, 2);

  // Achchiq osh is bitali-only so containerType was coerced to 'single'
  const achchiqItem = ord.items.find((i) => i.foodId === 'food_achchiq_osh');
  assert.equal(achchiqItem?.containerType, 'single');

  assert.equal(ord.totalQuantity, 12);
  const expectedAmount = 4 * 48000 + 6 * 55000 + 2 * 46000;
  assert.equal(ord.totalAmount, expectedAmount);
  assert.equal(ord.paidAmount, expectedAmount); // Auto-synced since paidAmount matched old totalAmount
  assert.equal(ord.isManuallyEdited, true);
  assert.equal(ord.editCount, 1);
  assert.equal(ord.editHistory?.length, 2);
});

test('applyManualOrderCorrection rolls back peresipka when erroneous large Bittali order is reduced or deleted', () => {
  const foods = makeFoods();
  // Osh has 20 Bittali, 50 Setli. Ordering 28 Bittali triggers 8 Set->Bittali peresipka.
  const intake = processGroupOrderMessage(
    'Zakaz(Lavka) 4: farxadskiy\n28 Osh',
    foods,
    'osiyo',
    true
  );
  assert.equal(intake.success, true);
  assert.equal(foods[0].lavka_given_count, 28);
  assert.equal(foods[0].replate_needed, 8);
  assert.equal(calculateBitaliRemainingBalance(foods[0]), 0);
  assert.equal(calculateSetRemainingBalance(foods[0]), 42);

  // Admin corrects typo: 28 -> 8 Osh
  const corrected = applyManualOrderCorrection(
    intake.order!,
    {
      items: [{ foodId: 'food_osh', foodName: 'Ош (Плов)', quantity: 8, containerType: 'single' }],
      branch: 'osiyo',
      channel: 'lavka',
      groupTitle: 'Farxadskiy',
    },
    foods
  );
  assert.equal(corrected.success, true);
  assert.equal(foods[0].lavka_given_count, 8);
  assert.equal(foods[0].replate_needed, 0); // Peresipka rolled back completely!
  assert.equal(calculateBitaliRemainingBalance(foods[0]), 12);
  assert.equal(calculateSetRemainingBalance(foods[0]), 50);

  // Then delete the order completely -> everything back to pristine initial state
  const removed = removeOrCancelGroupOrder(corrected.order!, foods, [corrected.order!], 'delete');
  assert.equal(removed.success, true);
  assert.equal(removed.groupOrders.length, 0);
  assert.equal(foods[0].lavka_given_count, 0);
  assert.equal(foods[0].replate_needed, 0);
  assert.equal(calculateTotalCooked(foods[0]), 70);
  assert.equal(calculateBitaliRemainingBalance(foods[0]), 20);
  assert.equal(calculateSetRemainingBalance(foods[0]), 50);
});

test('removeOrCancelGroupOrder is idempotent on cancelled orders (no double rollback)', () => {
  const foods = makeFoods();
  const orderA = processGroupOrderMessage('Zakaz 10\nOsh 5', foods, 'osiyo', true).order!;
  const orderB = processGroupOrderMessage('Zakaz 11\nOsh 3', foods, 'osiyo', true).order!;
  assert.equal(foods[0].set_sold_count, 8);

  const cancelledA = removeOrCancelGroupOrder(orderA, foods, [orderA, orderB], 'cancel');
  assert.equal(cancelledA.order.status, 'cancelled');
  assert.equal(foods[0].set_sold_count, 3);

  // Deleting an already cancelled order must NOT subtract orderA's 5 again!
  const deletedA = removeOrCancelGroupOrder(cancelledA.order, foods, cancelledA.groupOrders, 'delete');
  assert.equal(deletedA.groupOrders.length, 1);
  assert.equal(foods[0].set_sold_count, 3);
});

test('reconcileOrdersOntoFoods preserves manually edited containerType when Kollektiv menu is re-applied', () => {
  const foods = makeFoods();
  // Raw message originally lacked "(bitali idishda)", so parser would guess 'set'
  const intake = processGroupOrderMessage('Zakaz 50\nOsh 10', foods, 'osiyo', true).order!;
  // Admin manually switches it to 'single' (Bittali)
  const corrected = applyManualOrderCorrection(
    intake,
    {
      items: [{ foodId: 'food_osh', foodName: 'Ош (Плов)', quantity: 10, containerType: 'single' }],
      branch: 'osiyo',
      channel: 'chaka_savdo',
    },
    foods
  ).order!;

  // Later Kollektiv menu is updated -> reconcileOrdersOntoFoods runs with fresh planned food counts
  const freshFoods = makeFoods();
  const reconciled = reconcileOrdersOntoFoods(freshFoods, [corrected]);
  const osh = reconciled.find((f) => f.id === 'food_osh')!;
  assert.equal(osh.single_sold_count, 10);
  assert.equal(osh.set_sold_count, 0);
  assert.equal(corrected.items[0].containerType, 'single');
});

test('applyManualOrderCorrection rejects invalid inputs safely without mutating stock', () => {
  const foods = makeFoods();
  const intake = processGroupOrderMessage('Zakaz 60\nOsh 5', foods, 'osiyo', true).order!;

  const emptyErr = applyManualOrderCorrection(intake, { items: [] }, foods);
  assert.equal(emptyErr.success, false);
  assert.equal(foods[0].set_sold_count, 5);

  const zeroQtyErr = applyManualOrderCorrection(
    intake,
    { items: [{ foodId: 'food_osh', foodName: 'Ош (Плов)', quantity: 0, containerType: 'set' }] },
    foods
  );
  assert.equal(zeroQtyErr.success, false);
  assert.equal(foods[0].set_sold_count, 5);
});
