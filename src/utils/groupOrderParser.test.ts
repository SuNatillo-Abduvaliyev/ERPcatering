import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRawGroupOrderMessage,
  processGroupOrderMessage,
  extractClientUsername,
} from './groupOrderParser';
import { parseKollektivMenu, applyKollektivMenuToFoods } from './menuParser';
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

test('processGroupOrderMessage auto-deducts Setli inventory for Osiyo non-Lavka order by default', () => {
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
  assert.equal(result.order.items[0].containerType, 'set');
  assert.equal(result.order.items[1].containerType, 'set');

  const jarkopFood = foods.find((f: FoodCalculatorItem) => f.id === 'food_jarkop');
  assert.equal(jarkopFood.set_sold_count, 3);
  assert.equal(jarkopFood.single_sold_count, 0);

  const oshFood = foods.find((f: FoodCalculatorItem) => f.id === 'food_osh');
  assert.equal(oshFood.set_sold_count, 2);
  assert.equal(oshFood.single_sold_count, 0);

  assert.ok(result.summaryMessage.includes('Osiyo Catering'));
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

  const mantiFood = foods.find((f: FoodCalculatorItem) => f.id === 'food_manti');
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

test('end-to-end menu entry + real-world Zakaz 50, Zakaz 41, Zakaz 42 typos deduct accurately across Setli & Bittali-only', () => {
  const menuText = `Setli
Перзола 20
Долма 30
Бифштекс 20
Крылышки 30

Suyiq 25

Bittali
Перзола 40
Долма 50
Бифштекс 40
Крылышки 50
Go'sht say 30`;

  const parsedMenu = parseKollektivMenu(menuText);
  assert.equal(parsedMenu.success, true);

  const foods = applyKollektivMenuToFoods(parsedMenu, []);

  // 1. Zakaz 50 with flag emoji and ZWJ emojis on notes -> defaults to Setli for Set+Bittali dishes
  const res50 = processGroupOrderMessage(
    `Zakaz 50 🇯

Перзола 10
Долма 12

Sho’rvasi🙅‍♀🙅‍♀
Kofe berilmasin🙅‍♀🙅‍♀

+998990008558

13:30 ga`,
    foods,
    'osiyo',
    true
  );
  assert.equal(res50.success, true);
  assert.equal(res50.order?.orderNumber, 'Zakaz #50');

  const perzola = foods.find((f) => f.id === 'food_perzola')!;
  const dolma = foods.find((f) => f.id === 'food_tok')!;
  assert.equal(perzola.set_sold_count, 10);
  assert.equal(dolma.set_sold_count, 12);

  // 2. Zakaz 41 with Kirilishki typo
  const res41 = processGroupOrderMessage(
    `Zakaz 41 Moomkin✅mm

Kirilishki 6
Bifshteks 2`,
    foods,
    'osiyo',
    true
  );
  assert.equal(res41.success, true);

  // 3. Zakaz 42 with Bifwteks, Gowtsay (Bittali-only because absent from Setli!), Kriliwka, 2ta bish, 1ta qanot, suyuk 4
  const res42 = processGroupOrderMessage(
    `Zakaz 42 MYRAS✅mm

Bifwteks 2
Gowtsay 3
Kriliwka 6
2ta bish
1ta qanot
suyuk 4`,
    foods,
    'osiyo',
    true
  );
  assert.equal(res42.success, true);

  const bifshteks = foods.find((f) => f.id === 'food_bifshteks')!;
  const krilishki = foods.find((f) => f.id === 'food_krilishki')!;
  const goshtSay = foods.find((f) => f.id === 'food_gosht_say')!;
  const shurva = foods.find((f) => f.id === 'food_shurva')!;

  // Bifshteks: 2 (Zakaz 41) + 2 (Bifwteks) + 2 (2ta bish) = 6 (Setli)
  assert.equal(bifshteks.set_sold_count, 6);
  // Krilishki: 6 (Zakaz 41) + 6 (Kriliwka) + 1 (1ta qanot) = 13 (Setli)
  assert.equal(krilishki.set_sold_count, 13);
  // Go'sht Say: absent from Setli -> strictly Bittali (single_sold_count = 3, zero peresipka)
  assert.equal(goshtSay.is_bitali_only, true);
  assert.equal(goshtSay.single_sold_count, 3);
  assert.equal(goshtSay.set_sold_count, 0);
  // Suyuq Sho'rva: 4 (Bittali-only)
  assert.equal(shurva.single_sold_count, 4);
});

test('Zakaz 50 with flag and keycap emojis (0️⃣0️⃣0️⃣) triggers Bittali->Setli Peresipka when Setli runs out', () => {
  const menuText = `Setli
Перзола 15

Bittali
Перзола 30`;
  const parsedMenu = parseKollektivMenu(menuText);
  const foods = applyKollektivMenuToFoods(parsedMenu, []);

  const rawText = `Zakaz 50 🇯 0️⃣0️⃣0️⃣:

Перзола 25

Sho’rvasi🙅‍♀🙅‍♀
Kofe berilmasin🙅‍♀🙅‍♀

+998990008558

13:30 ga`;

  const parsed = parseRawGroupOrderMessage(rawText, 'osiyo', true);
  assert.equal(parsed.orderNumber, 'Zakaz #50');
  assert.equal(parsed.phone, '+998 99 000 85 58');
  assert.equal(parsed.targetTime, '13:30');
  assert.ok(!parsed.notes.includes('0'));
  assert.ok(!parsed.groupTitle);
  assert.equal(parsed.rawDishes.length, 1);
  assert.equal(parsed.rawDishes[0].quantity, 25);

  const res = processGroupOrderMessage(rawText, foods, 'osiyo', true);
  assert.equal(res.success, true);
  assert.equal(res.order?.totalQuantity, 25);
  const perzola = foods.find((f) => f.id === 'food_perzola')!;
  assert.equal(perzola.set_sold_count, 25);
  assert.equal(perzola.replate_to_set, 10);
});

test('strictly rejects non-Zakaz numeric messages and prevents phantom dishes from address/note numbers', async () => {
  const { startsWithZakazPrefix, looksLikeGroupOrder } = await import('./groupOrderParser');
  const foods = JSON.parse(JSON.stringify(SAMPLE_FOODS)) as FoodCalculatorItem[];

  // Non-Zakaz chatter with dishes and/or numbers must be rejected
  const nonOrderSamples = [
    'Osh 5',
    'Manti 10 ketdi',
    'Ishonchga 20 osh berildi',
    'Say 15 bitali qoldi',
    '120.000',
    '12:30_13:30',
    'Bugun zakazlar 25 ta bo‘ldi',
    'Zakazda 4 ta osh bor edi',
    'Osh 2\nManti 3\n901234567',
  ];

  for (const sample of nonOrderSamples) {
    assert.equal(startsWithZakazPrefix(sample), false, `Expected non-Zakaz: ${sample}`);
    assert.equal(looksLikeGroupOrder(sample), false, `Expected looksLikeGroupOrder=false: ${sample}`);
    const res = processGroupOrderMessage(sample, foods, 'osiyo', true);
    assert.equal(res.success, false);
    assert.equal(res.order, null);
  }

  // Stock remains 100% untouched after all non-Zakaz chatter
  assert.equal(foods.find((f) => f.id === 'food_osh')?.set_sold_count, 0);
  assert.equal(foods.find((f) => f.id === 'food_manti')?.single_sold_count, 0);
  assert.equal(foods.length, 3);

  // Valid Zakaz with numeric address/note lines ("3 qavat", "15 minutda") only deducts real dishes
  const validRes = processGroupOrderMessage(
    `Zakaz 77 Ali
Osh 2
3 qavat
15 minutda
+998901112233`,
    foods,
    'osiyo',
    true
  );
  assert.equal(validRes.success, true);
  assert.equal(validRes.order?.totalQuantity, 2);
  assert.equal(validRes.order?.items.length, 1);
  assert.equal(foods.length, 3);
  assert.equal(foods.find((f) => f.id === 'food_osh')?.set_sold_count, 2);
});

test('recognizes minor predictable typos (Ow, Bifshtdks, Jarlob) without inventing phantom dishes', () => {
  const menuFoods = applyKollektivMenuToFoods(
    parseKollektivMenu(`Setli
Ош 30
Бифштекс 20
Жаркоп 15

Bittali
Ош 20
Бифштекс 10
Жаркоп 10`),
    []
  );

  const res = processGroupOrderMessage(
    `Zakaz 88 Rustam
Ow 2
Bifshtdks 3
Jarlob 1
+998901234567`,
    menuFoods,
    'osiyo',
    true
  );

  assert.equal(res.success, true);
  assert.equal(menuFoods.length, 3);
  assert.equal(menuFoods.find((f) => f.id === 'food_osh')?.set_sold_count, 2);
  assert.equal(menuFoods.find((f) => f.id === 'food_bifshteks')?.set_sold_count, 3);
  assert.equal(menuFoods.find((f) => f.id === 'food_jarkop')?.set_sold_count, 1);
});

test('blocks completely unintelligible dish names, mutates ZERO stock, and builds humorous @OsiyoCateringAdmin / @IshonchlitaomAdmin replies', async () => {
  const { buildFunnyUnknownDishReply, reconcileOrdersOntoFoods } = await import('./groupOrderParser');
  const foods = JSON.parse(JSON.stringify(SAMPLE_FOODS)) as FoodCalculatorItem[];

  // 1. Mixed valid + completely garbled dish in Osiyo group -> must abort without creating phantom foods or deducting Osh!
  const osiyoGarbled = processGroupOrderMessage(
    `Zakaz 91 Anvar
Osh 2
Xyzqweasd 4
+998901234567`,
    foods,
    'osiyo',
    true
  );

  assert.equal(osiyoGarbled.success, false);
  assert.equal(osiyoGarbled.order, null);
  assert.equal(osiyoGarbled.errorCode, 'UNRECOGNIZED_DISH');
  assert.equal(osiyoGarbled.unrecognizedDishes?.length, 1);
  assert.equal(osiyoGarbled.unrecognizedDishes?.[0].nameQuery, 'Xyzqweasd');
  assert.equal(osiyoGarbled.unrecognizedDishes?.[0].quantity, 4);

  // Stock and food list remain 100% untouched
  assert.equal(foods.length, 3);
  assert.equal(foods.find((f) => f.id === 'food_osh')?.set_sold_count, 0);

  const osiyoReply = buildFunnyUnknownDishReply(
    'osiyo',
    osiyoGarbled.unrecognizedDishes!,
    osiyoGarbled.parsedOrderNumber
  );
  assert.ok(osiyoReply.includes('@OsiyoCateringAdmin'));
  assert.ok(osiyoReply.includes('Xyzqweasd'));
  assert.ok(osiyoReply.includes('Zakaz #91'));

  // 2. Garbled dish in Ishonchli Taom group -> tags @IshonchlitaomAdmin
  const ishonchGarbled = processGroupOrderMessage(
    `Zakaz 17
Kalamushpalov 3
901112233`,
    foods,
    'ishonch',
    true
  );
  assert.equal(ishonchGarbled.success, false);
  assert.equal(ishonchGarbled.errorCode, 'UNRECOGNIZED_DISH');
  const ishonchReply = buildFunnyUnknownDishReply(
    'ishonch',
    ishonchGarbled.unrecognizedDishes!,
    ishonchGarbled.parsedOrderNumber
  );
  assert.ok(ishonchReply.includes('@IshonchlitaomAdmin'));
  assert.ok(ishonchReply.includes('Kalamushpalov'));

  // 3. Address/district lines (Chilonzor 5, 12-dom, 100 ming) do NOT falsely trigger UNRECOGNIZED_DISH
  const validAddressOrder = processGroupOrderMessage(
    `Zakaz 92 Dilnoza
Osh 3
Chilonzor 5
12-dom
100 ming`,
    foods,
    'osiyo',
    true
  );
  assert.equal(validAddressOrder.success, true);
  assert.equal(validAddressOrder.order?.totalQuantity, 3);
  assert.equal(foods.find((f) => f.id === 'food_osh')?.set_sold_count, 3);

  // 4. applyKollektivMenuToFoods prunes yesterday's unmentioned dishes, and reconcileOrdersOntoFoods never invents phantom foods
  const nextDayMenu = applyKollektivMenuToFoods(
    parseKollektivMenu(`Setli\nОш 40\n\nBittali\nОш 20`),
    foods
  );
  assert.equal(nextDayMenu.length, 1);
  assert.equal(nextDayMenu[0].id, 'food_osh');

  const reconciled = reconcileOrdersOntoFoods(nextDayMenu, [
    {
      id: 'old_bad',
      orderNumber: 'Zakaz #1',
      branch: 'osiyo',
      channel: 'chaka_savdo',
      clientPhone: '901234567',
      targetTime: '12:00',
      items: [
        {
          foodId: 'food_phantom_garbage',
          foodName: 'Xyzqweasd',
          quantity: 5,
          unitPrice: 45000,
          totalPrice: 225000,
          containerType: 'single',
        },
      ],
      totalQuantity: 5,
      totalAmount: 225000,
      status: 'new',
      rawText: 'Zakaz 1\nXyzqweasd 5',
      createdAt: new Date().toISOString(),
    },
  ]);
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].id, 'food_osh');
});


