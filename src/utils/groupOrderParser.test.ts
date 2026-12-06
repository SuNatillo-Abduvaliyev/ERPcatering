import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRawGroupOrderMessage,
  processGroupOrderMessage,
  formatUzbekPhone,
  extractClientUsername,
} from './groupOrderParser';
import { FoodCalculatorItem } from '../types';

const SAMPLE_FOODS: FoodCalculatorItem[] = [
  {
    id: 'food_jarkop',
    food_name: 'Жаркоп',
    set_planned_count: 50,
    single_planned_count: 30,
    set_excess_count: 0,
    single_excess_count: 0,
    set_sold_count: 0,
    single_sold_count: 0,
    ishonch_given_count: 0,
    mahalla_given_count: 0,
    lavka_given_count: 0,
    replate_needed: 0,
    unit_price_set: 60000,
    unit_price_single: 50000,
    is_bitali_only: false,
  },
  {
    id: 'food_osh',
    food_name: 'Ош (Плов)',
    set_planned_count: 100,
    single_planned_count: 80,
    set_excess_count: 0,
    single_excess_count: 0,
    set_sold_count: 0,
    single_sold_count: 0,
    ishonch_given_count: 0,
    mahalla_given_count: 0,
    lavka_given_count: 0,
    replate_needed: 0,
    unit_price_set: 52000,
    unit_price_single: 42000,
    is_bitali_only: false,
  },
  {
    id: 'food_manti',
    food_name: 'Манти',
    set_planned_count: 0,
    single_planned_count: 60,
    set_excess_count: 0,
    single_excess_count: 0,
    set_sold_count: 0,
    single_sold_count: 0,
    ishonch_given_count: 0,
    mahalla_given_count: 0,
    lavka_given_count: 0,
    replate_needed: 0,
    unit_price_set: 0,
    unit_price_single: 40000,
    is_bitali_only: true,
  },
];

test('parseRawGroupOrderMessage handles user real-world order with branch and notes', () => {
  const rawText = `❤️ Zakaz ❤️ 22 Азияга  Xod ❤️ dok ❤️ ✅o

Jarkop 3
Osh 2

+998949808806

Eski qora idishda`;

  const parsed = parseRawGroupOrderMessage(rawText);

  assert.equal(parsed.orderNumber, 'Zakaz #22');
  assert.equal(parsed.branch, 'osiyo');
  assert.equal(parsed.phone, '+998 94 980 88 06');
  assert.ok(parsed.notes.includes('Eski qora idishda'));
  assert.equal(parsed.rawDishes.length, 2);

  const jarkop = parsed.rawDishes.find((d) => d.nameQuery.toLowerCase().includes('jarkop'));
  assert.ok(jarkop);
  assert.equal(jarkop.quantity, 3);

  const osh = parsed.rawDishes.find((d) => d.nameQuery.toLowerCase().includes('osh'));
  assert.ok(osh);
  assert.equal(osh.quantity, 2);
});

test('processGroupOrderMessage auto-deducts inventory for Osiyo Catering order', () => {
  const foods = JSON.parse(JSON.stringify(SAMPLE_FOODS));
  const rawText = `❤️ Zakaz ❤️ 22 Азияга  Xod ❤️ dok ❤️ ✅o

Jarkop 3
Osh 2

+998949808806

Eski qora idishda`;

  const result = processGroupOrderMessage(rawText, foods);

  assert.equal(result.success, true);
  assert.ok(result.order);
  assert.equal(result.order.orderNumber, 'Zakaz #22');
  assert.equal(result.order.branch, 'osiyo');

  const jarkopFood = foods.find((f: any) => f.id === 'food_jarkop');
  assert.equal(jarkopFood.single_sold_count, 3);

  const oshFood = foods.find((f: any) => f.id === 'food_osh');
  assert.equal(oshFood.single_sold_count, 2);

  assert.ok(result.summaryMessage.includes('Osiyo Catering'));
  assert.ok(result.summaryMessage.includes('50 000'));
});

test('processGroupOrderMessage handles Ishonch branch order strictly in Bittali', () => {
  const foods = JSON.parse(JSON.stringify(SAMPLE_FOODS));
  const rawText = `Zakaz 15 Ishonch
Manti 10
+998901234567
12:30 ga`;

  const result = processGroupOrderMessage(rawText, foods);

  assert.equal(result.success, true);
  assert.equal(result.order?.branch, 'ishonch');
  assert.equal(result.order?.items[0].containerType, 'single');

  const mantiFood = foods.find((f: any) => f.id === 'food_manti');
  assert.equal(mantiFood.single_sold_count, 10);
  assert.equal(result.order?.paymentStatus, 'pending');
});

test('extractClientUsername and processGroupOrderMessage preserve Telegram @username without picking bot handle', () => {
  assert.equal(extractClientUsername('Zakaz 5 @osiyodeliverybot @rustam_dev Osh 2'), 'rustam_dev');
  const foods = JSON.parse(JSON.stringify(SAMPLE_FOODS));
  const res = processGroupOrderMessage('Zakaz 19\nOsh 3\n901234567\n@dilnoza_99', foods, 'osiyo', true, {
    preservePaymentStatus: 'paid_card',
    preservePaidAmount: 135000,
  });
  assert.equal(res.success, true);
  assert.equal(res.order?.clientUsername, 'dilnoza_99');
  assert.equal(res.order?.totalQuantity, 3);
  assert.equal(res.order?.paymentStatus, 'paid_card');
  assert.equal(res.order?.paidAmount, 135000);
});
