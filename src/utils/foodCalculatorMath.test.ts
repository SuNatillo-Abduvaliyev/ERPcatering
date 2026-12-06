import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotalCooked,
  calculateDispatchedOrSold,
  calculateMainKitchenRemainingStock,
  calculateSetRemainingBalance,
  calculateBitaliRemainingBalance,
  executePeresipka,
  processBranchTransfer,
} from './foodCalculatorMath';
import { parseKollektivMenu, applyKollektivMenuToFoods } from './menuParser';
import {
  processGroupOrderMessage,
  looksLikeGroupOrder,
  reverseGroupOrderFromFoods,
  computeAddedItemsDiff,
  aggregateLavkaWeeklyHistory,
  reconcileOrdersOntoFoods,
} from './groupOrderParser';
import { getTashkentDateKey } from './tashkentTime';
import { parseCaptionHints, createBrandedMenuPoster } from '../services/telegramMediaGenerator';
import { FoodCalculatorItem, GroupOrder } from '../types';
import sharp from 'sharp';

function createDish(overrides: Partial<FoodCalculatorItem> = {}): FoodCalculatorItem {
  return {
    id: 'food_kotlet',
    food_name: 'Котлет',
    set_planned_count: 55,
    single_planned_count: 50,
    set_excess_count: 0,
    single_excess_count: 0,
    set_sold_count: 0,
    single_sold_count: 0,
    ishonch_given_count: 0,
    mahalla_given_count: 0,
    lavka_given_count: 0,
    replate_needed: 0,
    unit_price_set: 55000,
    unit_price_single: 45000,
    is_bitali_only: false,
    ...overrides,
  };
}

test('Zero-Sum invariant holds across sales, Peresipka, and branch transfers', () => {
  const kotlet = createDish({ set_planned_count: 50, single_planned_count: 30 });
  assert.equal(calculateTotalCooked(kotlet), 80);
  assert.equal(calculateMainKitchenRemainingStock(kotlet), 80);

  // Sell 30 Bitali
  kotlet.single_sold_count += 30;
  assert.equal(calculateBitaliRemainingBalance(kotlet), 0);
  assert.equal(calculateSetRemainingBalance(kotlet), 50);
  assert.equal(calculateMainKitchenRemainingStock(kotlet), 50);

  // Auto-Peresipka 5 Set -> Bitali and sell 5 Bitali
  const perRes = executePeresipka(kotlet, 5);
  assert.equal(perRes.success, true);
  assert.equal(perRes.converted, 5);
  kotlet.single_sold_count += 5;

  assert.equal(calculateSetRemainingBalance(kotlet), 45);
  assert.equal(calculateBitaliRemainingBalance(kotlet), 0);
  assert.equal(calculateDispatchedOrSold(kotlet), 35);
  assert.equal(calculateMainKitchenRemainingStock(kotlet), 45);
  assert.equal(
    calculateSetRemainingBalance(kotlet) + calculateBitaliRemainingBalance(kotlet),
    calculateMainKitchenRemainingStock(kotlet)
  );

  // Dispatch 10 to Ishonchli Taom (triggers auto-peresipka 10)
  const dispRes = processBranchTransfer(kotlet, 'ishonch', 10);
  assert.equal(dispRes.success, true);
  assert.equal(dispRes.autoPeresipkaCount, 10);
  assert.equal(calculateSetRemainingBalance(kotlet), 35);
  assert.equal(calculateBitaliRemainingBalance(kotlet), 0);
  assert.equal(calculateMainKitchenRemainingStock(kotlet), 35);

  // Return 4 from Ishonchli Taom
  const retRes = processBranchTransfer(kotlet, 'ishonch', -4);
  assert.equal(retRes.success, true);
  assert.equal(kotlet.ishonch_given_count, 6);
  assert.equal(calculateBitaliRemainingBalance(kotlet), 4);
  assert.equal(calculateMainKitchenRemainingStock(kotlet), 39);
});

test('Bitali-only dishes strictly forbid Peresipka', () => {
  const soup = createDish({
    id: 'food_shurva',
    food_name: 'Suyuq Sho‘rva',
    set_planned_count: 0,
    single_planned_count: 50,
    is_bitali_only: true,
  });

  const res = executePeresipka(soup, 5);
  assert.equal(res.success, false);
  assert.equal(res.converted, 0);
});

test('parseKollektivMenu & applyKollektivMenuToFoods build foods cleanly from empty []', () => {
  const rawMenu = `Setli
Котлет 55
Манти 180

Suyiq 50

Bittali
Котлет 50
Манти 200

Itogo
Котлет 105
Манти 380`;

  const parsed = parseKollektivMenu(rawMenu);
  assert.equal(parsed.success, true);
  assert.equal(parsed.soup_count, 50);
  assert.equal(parsed.discrepancies.length, 0);

  const foods = applyKollektivMenuToFoods(parsed, []);
  const soup = foods.find((f) => f.id === 'food_shurva');
  const kotlet = foods.find((f) => f.food_name === 'Котлет');
  assert.ok(soup);
  assert.equal(soup.single_planned_count, 50);
  assert.equal(soup.is_bitali_only, true);
  assert.ok(kotlet);
  assert.equal(kotlet.set_planned_count, 55);
  assert.equal(kotlet.single_planned_count, 50);
});

test('Ishonchli Taom group orders always force Bittali container, lock branch, and forbid Peresipka', () => {
  const foods = [
    createDish({ id: 'food_osh', food_name: 'Ош (Плов)', set_planned_count: 20, single_planned_count: 5 }),
  ];

  // Cyrillic order without "zakaz" word is still detected
  assert.equal(looksLikeGroupOrder('Манти 3\nОш 2\n901234567'), true);
  assert.equal(looksLikeGroupOrder('Nechta qoldi?'), false);

  // Bound Ishonchli group order even mentioning "osiyo" and "setli" stays locked to ishonch + single + NO Peresipka
  const ishonchRes = processGroupOrderMessage('Osiyo kuryer setli\nOsh 3\n+998901234567', foods, 'ishonch', true);
  assert.equal(ishonchRes.success, true);
  assert.ok(ishonchRes.order);
  assert.equal(ishonchRes.order.branch, 'ishonch');
  assert.equal(ishonchRes.order.items[0].containerType, 'single');
  assert.equal(ishonchRes.order.items[0].peresipkaApplied, undefined);
  assert.equal(foods[0].replate_needed, 0);
  assert.equal(calculateBitaliRemainingBalance(foods[0]), 2);

  // Even when Ishonchli exceeds Bitali balance, Peresipka is NEVER triggered for Ishonchli
  const ishonchOverFoods = [
    createDish({ id: 'food_osh', food_name: 'Ош (Плов)', set_planned_count: 20, single_planned_count: 2 }),
  ];
  const ishonchOverRes = processGroupOrderMessage('Zakaz 99\nOsh 5\n+998901234567', ishonchOverFoods, 'ishonch', true);
  assert.equal(ishonchOverRes.success, true);
  assert.equal(ishonchOverRes.order?.items[0].peresipkaApplied, undefined);
  assert.equal(ishonchOverFoods[0].replate_needed, 0);

  // Osiyo order asking 5 Bitali when 2 remain triggers 3 auto-peresipka from Set
  const osiyoRes = processGroupOrderMessage('Zakaz 13 Osiyo\nOsh 5\n+998901234568', foods, 'osiyo', true);
  assert.equal(osiyoRes.success, true);
  assert.ok(osiyoRes.order);
  assert.equal(osiyoRes.order.branch, 'osiyo');
  assert.equal(osiyoRes.order.items[0].peresipkaApplied, 3);
  assert.equal(calculateSetRemainingBalance(foods[0]), 17);
});

test('Real group order parser ignores phone numbers, time ranges, and price amounts as dish quantities', () => {
  const foods: FoodCalculatorItem[] = [];
  const res = processGroupOrderMessage(
    'Zakaz 20:Gulchehra Mirzayeva:\n\nWawlik 2\nLagmon 1\n\n12:00-13:00\n\n901151004\n977781905 Темур ака\n\n120.000',
    foods,
    'ishonch',
    true
  );
  assert.equal(res.success, true);
  assert.ok(res.order);
  assert.equal(res.order.branch, 'ishonch');
  assert.equal(res.order.totalQuantity, 3);
  assert.equal(res.order.items.length, 2);
  assert.equal(res.order.clientPhone, '+998 90 115 10 04');
  assert.equal(res.order.targetTime, '12:00-13:00');
});

test('Mahalla Catering repeated Telegram message edits sum blocks cleanly with ZERO double-counting', () => {
  const foods: FoodCalculatorItem[] = [
    createDish({ id: 'food_kfc', food_name: 'Кфс (KFC)', set_planned_count: 50, single_planned_count: 32 }),
    createDish({ id: 'food_lagmon', food_name: 'Лагмон', set_planned_count: 20, single_planned_count: 60 }),
    createDish({ id: 'food_balero', food_name: 'Kuritsa Balero', set_planned_count: 10, single_planned_count: 30 }),
    createDish({ id: 'food_moshkichiri', food_name: 'Moshkichiri', set_planned_count: 0, single_planned_count: 50, is_bitali_only: true }),
    createDish({ id: 'food_shashlik', food_name: 'Tovuq Shashlik', set_planned_count: 20, single_planned_count: 40 }),
  ];

  // Initial message from Admin
  const msg1 = `Кфс 30
Лагмон 40
Балеро 20
Мошкичири 25
Товук шашлык 35`;

  const res1 = processGroupOrderMessage(msg1, foods, 'osiyo', true, {
    telegramMessageKey: '-1001:42',
  });
  assert.equal(res1.success, true);
  assert.ok(res1.order);
  assert.equal(res1.order.channel, 'mahalla');
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.mahalla_given_count, 30);
  assert.equal(foods.find((f) => f.id === 'food_lagmon')?.mahalla_given_count, 40);

  // Edit #1: Admin appends new dishes at the bottom of the same message
  const msg2 = `${msg1}

Балеро 7
Лагмон 3
Кфс 3`;

  reverseGroupOrderFromFoods(res1.order, foods);
  // After rollback, mahalla_given_count must return to 0 and peresipka reverted
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.mahalla_given_count, 0);
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.replate_needed, 0);

  const res2 = processGroupOrderMessage(msg2, foods, 'osiyo', true, {
    telegramMessageKey: '-1001:42',
    preserveOrderId: res1.order.id,
    preserveOrderNumber: res1.order.orderNumber,
    preserveCreatedAt: res1.order.createdAt,
    editCount: 1,
  });
  assert.equal(res2.success, true);
  assert.ok(res2.order);
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.mahalla_given_count, 33);
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.replate_needed, 1); // 32 Bitali + 1 Set peresipka = 33
  assert.equal(foods.find((f) => f.id === 'food_lagmon')?.mahalla_given_count, 43);
  assert.equal(foods.find((f) => f.id === 'food_balero')?.mahalla_given_count, 27);

  // Edit #2: Final full accumulated message from user's specification
  const msg3 = `${msg2}

Мошкичири 5
Кфс 2
Лагмон 1

Балеро 1
Мошкичири 1

Лагмон 4`;

  reverseGroupOrderFromFoods(res2.order, foods);
  const res3 = processGroupOrderMessage(msg3, foods, 'osiyo', true, {
    telegramMessageKey: '-1001:42',
    preserveOrderId: res1.order.id,
    preserveOrderNumber: res1.order.orderNumber,
    preserveCreatedAt: res1.order.createdAt,
    editCount: 2,
  });

  assert.equal(res3.success, true);
  assert.ok(res3.order);
  assert.equal(res3.order.channel, 'mahalla');
  assert.equal(res3.order.editCount, 2);
  // Exact sums: KFC=35, Lagmon=48, Balero=28, Moshkichiri=31, Tovuq Shashlik=35
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.mahalla_given_count, 35);
  assert.equal(foods.find((f) => f.id === 'food_kfc')?.replate_needed, 3); // 32 + 3 = 35
  assert.equal(foods.find((f) => f.id === 'food_lagmon')?.mahalla_given_count, 48);
  assert.equal(foods.find((f) => f.id === 'food_balero')?.mahalla_given_count, 28);
  assert.equal(foods.find((f) => f.id === 'food_moshkichiri')?.mahalla_given_count, 31);
  assert.equal(foods.find((f) => f.id === 'food_shashlik')?.mahalla_given_count, 35);
  assert.equal(res3.order.totalQuantity, 35 + 48 + 28 + 31 + 35);
});

test('Lavka and Chaka Savdo templates strictly separate channels, group titles, and Setli vs Bittali containers', () => {
  const foods: FoodCalculatorItem[] = [
    createDish({ id: 'food_osh', food_name: 'Ош (Плов)', set_planned_count: 30, single_planned_count: 30 }),
    createDish({ id: 'food_kfc', food_name: 'Кфс (KFC)', set_planned_count: 30, single_planned_count: 30 }),
    createDish({ id: 'food_shashlik', food_name: 'Tovuq Shashlik', set_planned_count: 30, single_planned_count: 30 }),
    createDish({ id: 'food_balero', food_name: 'Kuritsa Balero', set_planned_count: 30, single_planned_count: 30 }),
    createDish({ id: 'food_lagmon', food_name: 'Лагмон', set_planned_count: 30, single_planned_count: 30 }),
    createDish({ id: 'food_shurva', food_name: 'Suyuq Sho‘rva', set_planned_count: 0, single_planned_count: 40, is_bitali_only: true }),
  ];

  // 1. Lavka Kadishva template (strictly Bittali)
  const lavkaMsg = `Zakaz(Lavka) 4: kadishva✅a

9 osh
(bitali idishda)`;
  const lavkaRes = processGroupOrderMessage(lavkaMsg, foods, 'osiyo', true);
  assert.equal(lavkaRes.success, true);
  assert.ok(lavkaRes.order);
  assert.equal(lavkaRes.order.channel, 'lavka');
  assert.equal(lavkaRes.order.groupTitle, 'Kadishva');
  assert.equal(lavkaRes.order.items[0].containerType, 'single');
  assert.equal(lavkaRes.order.items[0].quantity, 9);
  assert.equal(foods.find((f) => f.id === 'food_osh')?.lavka_given_count, 9);

  // 2. Chaka Savdo Setli template (main dishes in Set, Shorva stays Bittali)
  const chakaMsg = `Zakaz(Chaka Savdo) 27: doctor

Kfs 4
Shashlik 2
Balero 2
Lagmon 2

Shorva 8🍲🍲
(Setli idishda)
12:00-13:00

Medikal Nur klinika
977490850 klinikani nomeri`;
  const chakaRes = processGroupOrderMessage(chakaMsg, foods, 'osiyo', true);
  assert.equal(chakaRes.success, true);
  assert.ok(chakaRes.order);
  assert.equal(chakaRes.order.channel, 'chaka_savdo');
  assert.equal(chakaRes.order.clientPhone, '+998 97 749 08 50');
  assert.equal(chakaRes.order.targetTime, '12:00-13:00');
  assert.equal(chakaRes.order.items.find((i) => i.foodId === 'food_kfc')?.containerType, 'set');
  assert.equal(chakaRes.order.items.find((i) => i.foodId === 'food_lagmon')?.containerType, 'set');
  assert.equal(chakaRes.order.items.find((i) => i.foodId === 'food_shurva')?.containerType, 'single');
  assert.equal(chakaRes.order.totalQuantity, 18);
});

test('Farxadskiy Lavka double-space format and Say dish parsing work cleanly', () => {
  const foods: FoodCalculatorItem[] = [
    createDish({ id: 'food_osh', food_name: 'Ош (Плов)', set_planned_count: 50, single_planned_count: 30 }),
    createDish({ id: 'food_say', food_name: 'Say', set_planned_count: 0, single_planned_count: 40, is_bitali_only: true }),
  ];

  const farxadMsg = `Zakaz(Lavka) 1: farxadskiy✅b\n \n6  Osh`;
  const farxadRes = processGroupOrderMessage(farxadMsg, foods, 'osiyo', true);
  assert.equal(farxadRes.success, true);
  assert.ok(farxadRes.order);
  assert.equal(farxadRes.order.channel, 'lavka');
  assert.equal(farxadRes.order.groupTitle, 'Farxadskiy');
  assert.equal(farxadRes.order.items[0].containerType, 'single');
  assert.equal(farxadRes.order.items[0].quantity, 6);
  assert.equal(foods.find((f) => f.id === 'food_osh')?.lavka_given_count, 6);

  const sayMsg = `Zakaz(Lavka) 2: chilonzor✅a\n\n8 Say`;
  const sayRes = processGroupOrderMessage(sayMsg, foods, 'osiyo', true);
  assert.equal(sayRes.success, true);
  assert.equal(sayRes.order?.channel, 'lavka');
  assert.equal(sayRes.order?.items[0].foodId, 'food_say');
  assert.equal(sayRes.order?.items[0].quantity, 8);
});

test('computeAddedItemsDiff & aggregateLavkaWeeklyHistory compute exact deltas and 7-day history', () => {
  const diff = computeAddedItemsDiff(
    [
      { foodId: 'food_kfc', foodName: 'Kfs', quantity: 30 },
      { foodId: 'food_lagmon', foodName: 'Lagmon', quantity: 40 },
    ],
    [
      { foodId: 'food_kfc', foodName: 'Kfs', quantity: 33 },
      { foodId: 'food_lagmon', foodName: 'Lagmon', quantity: 43 },
      { foodId: 'food_balero', foodName: 'Balero', quantity: 7 },
    ]
  );
  assert.deepEqual(diff, [
    { foodName: 'Kfs', quantity: 3 },
    { foodName: 'Lagmon', quantity: 3 },
    { foodName: 'Balero', quantity: 7 },
  ]);

  const weeklyOrders: GroupOrder[] = [
    {
      id: 'g1',
      orderNumber: 'Zakaz #1',
      branch: 'osiyo',
      channel: 'lavka',
      groupTitle: 'Farxadskiy',
      clientPhone: 'Kiritilmagan',
      targetTime: '12:00',
      notes: '',
      items: [{ foodId: 'food_osh', foodName: 'Osh', quantity: 6, unitPrice: 45000, totalPrice: 270000, containerType: 'single' }],
      totalQuantity: 6,
      totalAmount: 270000,
      status: 'new',
      rawText: 'Zakaz(Lavka) 1: farxadskiy\n6 Osh',
      createdAt: '2026-11-20T10:00:00Z',
    },
    {
      id: 'g2',
      orderNumber: 'Zakaz #2',
      branch: 'osiyo',
      channel: 'lavka',
      groupTitle: 'Farxadskiy',
      clientPhone: 'Kiritilmagan',
      targetTime: '12:00',
      notes: '',
      items: [{ foodId: 'food_osh', foodName: 'Osh', quantity: 9, unitPrice: 45000, totalPrice: 405000, containerType: 'single' }],
      totalQuantity: 9,
      totalAmount: 405000,
      status: 'new',
      rawText: 'Zakaz(Lavka) 2: farxadskiy\n9 Osh',
      createdAt: '2026-11-22T10:00:00Z',
    },
    {
      id: 'g_old',
      orderNumber: 'Zakaz #0',
      branch: 'osiyo',
      channel: 'lavka',
      groupTitle: 'Farxadskiy',
      clientPhone: 'Kiritilmagan',
      targetTime: '12:00',
      notes: '',
      items: [{ foodId: 'food_say', foodName: 'Say', quantity: 5, unitPrice: 45000, totalPrice: 225000, containerType: 'single' }],
      totalQuantity: 5,
      totalAmount: 225000,
      status: 'new',
      rawText: 'Zakaz(Lavka) 0: farxadskiy\n5 Say',
      createdAt: '2026-11-01T10:00:00Z',
    },
  ];

  const hist = aggregateLavkaWeeklyHistory(weeklyOrders, '2026-11-22', 7);
  assert.equal(hist.length, 1);
  assert.equal(hist[0].groupTitle, 'Farxadskiy');
  assert.equal(hist[0].dishes.length, 1); // g_old (>7 days ago) excluded
  assert.equal(hist[0].dishes[0].foodName, 'Osh');
  assert.equal(hist[0].dishes[0].totalQuantity, 15);
  assert.deepEqual(hist[0].dishes[0].dates, ['2026-11-20', '2026-11-22']);
});

test('Excess (Oshiqcha) counts factor into cooked and remaining balances cleanly', () => {
  const osh = createDish({
    id: 'food_osh',
    food_name: 'Osh',
    set_planned_count: 60,
    single_planned_count: 80,
    single_excess_count: 20, // Chef made +20 extra (140 -> 160)
    single_sold_count: 90,
  });
  assert.equal(calculateTotalCooked(osh), 160);
  assert.equal(calculateBitaliRemainingBalance(osh), 10);
  assert.equal(calculateMainKitchenRemainingStock(osh), 70);
});

test('parseCaptionHints and createBrandedMenuPoster generate valid PNG poster', async () => {
  const hints = parseCaptionHints("Bayramona Osh 45 000 so'm");
  assert.equal(hints.dishHint, 'Bayramona Osh');
  assert.equal(hints.priceHint, 45000);

  const sampleImg = await sharp({
    create: { width: 400, height: 300, channels: 3, background: { r: 180, g: 100, b: 40 } },
  })
    .jpeg()
    .toBuffer();

  const poster = await createBrandedMenuPoster(sampleImg, {
    dishName: 'Bayramona Osh',
    priceSom: 45000,
    tagline: 'Yangi pishgan, issiq va mazali!',
    badgeText: 'ERTANGI MENYU',
    telegramCaption: 'Test caption',
  });

  // Verify valid PNG magic header (89 50 4E 47)
  assert.equal(poster[0], 0x89);
  assert.equal(poster[1], 0x50);
  assert.equal(poster[2], 0x4e);
  assert.equal(poster[3], 0x47);
});

test('Mahalla order (Say, Nagets, Kuritsa s gribami, Krilishki, Bifshteks) reconciles cleanly with Bitali Kollektiv menu', () => {
  const preMenuFoods: FoodCalculatorItem[] = [];
  const orderRes = processGroupOrderMessage(
    'Mahalla\n\nСай 40\nНагетс 25\nКурица с грибами 40\nКрылышки 30\nБифштекс 5',
    preMenuFoods,
    'osiyo',
    true
  );
  assert.equal(orderRes.success, true);
  assert.ok(orderRes.order);
  assert.equal(orderRes.order.totalQuantity, 140);

  const rawMenu = `Setli
Say 100
Нагетс 50
Курица с грибами 60
Крылышки 40
Бифштекс 20

Bitali
Say 60
Нагетс 30
Курица с грибами 50
Крылышки 40
Бифштекс 10`;

  const parsedMenu = parseKollektivMenu(rawMenu);
  assert.equal(parsedMenu.success, true);

  const reconciled = reconcileOrdersOntoFoods(
    applyKollektivMenuToFoods(parsedMenu, preMenuFoods),
    [orderRes.order]
  );

  const say = reconciled.find((f) => f.food_name === 'Say');
  const nagets = reconciled.find((f) => f.food_name === 'Нагетс');
  const krilishki = reconciled.find((f) => f.food_name === 'Крылышки');
  assert.ok(say && nagets && krilishki);
  assert.equal(calculateBitaliRemainingBalance(say), 20);
  assert.equal(calculateBitaliRemainingBalance(nagets), 5);
  assert.equal(calculateBitaliRemainingBalance(krilishki), 10);
});

test('29. getTashkentDateKey resolves late-night UTC Dec 6 to Tashkent Dec 7', () => {
  // 2026-12-06T20:45:00Z = 2026-12-07 01:45 Asia/Tashkent
  assert.equal(getTashkentDateKey(new Date('2026-12-06T20:45:00.000Z')), '2026-12-07');
  // 2026-12-06T18:59:59Z = 2026-12-06 23:59 Asia/Tashkent
  assert.equal(getTashkentDateKey(new Date('2026-12-06T18:59:59.000Z')), '2026-12-06');
});

test('30. parseKollektivMenu supports colons, dashes, and trailing unit words (ta/dona)', () => {
  const raw = `Setli:
Kveskiy: 100 ta
Say - 120 dona
Suyuq(Sho'rva) 60

Bitali:
Kveskiy: 50 ta
Say - 60`;

  const parsed = parseKollektivMenu(raw);
  assert.equal(parsed.success, true);
  assert.equal(parsed.soup_count, 60);
  const kveskiy = parsed.items.find((i) => i.food_name === 'Киевский котлет');
  const say = parsed.items.find((i) => i.food_name === 'Say');
  assert.ok(kveskiy && say);
  assert.equal(kveskiy.set_count, 100);
  assert.equal(kveskiy.single_count, 50);
  assert.equal(say.set_count, 120);
  assert.equal(say.single_count, 60);
});

test('31. processGroupOrderMessage accurately disambiguates Kievskiy vs Kotlet, Osh vs Moshkichiri, and inline container lines', () => {
  const rawMenu = `Setli
Котлет 40
Киевский котлет 50
Moshkichiri 30
Ош 60

Bitali
Котлет 40
Киевский котлет 30
Moshkichiri 20
Ош 50`;

  const parsedMenu = parseKollektivMenu(rawMenu);
  const foods = applyKollektivMenuToFoods(parsedMenu, []);

  const orderRes = processGroupOrderMessage(
    `Zakaz(Chaka Savdo) 99: Anvar
Киевский котлет 10
2 Osh (bittali idishda)
Moshkichiri 5
901234567`,
    foods,
    'osiyo',
    true
  );

  assert.equal(orderRes.success, true);
  assert.ok(orderRes.order);
  const kotlet = foods.find((f) => f.food_name === 'Котлет')!;
  const kievskiy = foods.find((f) => f.food_name === 'Киевский котлет')!;
  const mosh = foods.find((f) => f.food_name === 'Moshkichiri')!;
  const osh = foods.find((f) => f.food_name === 'Ош (Плов)')!;

  assert.equal(kotlet.single_sold_count, 0);
  assert.equal(kievskiy.single_sold_count, 10);
  assert.equal(calculateBitaliRemainingBalance(kievskiy), 20);
  assert.equal(mosh.single_sold_count, 5);
  assert.equal(calculateBitaliRemainingBalance(mosh), 15);
  assert.equal(osh.single_sold_count, 2);
  assert.equal(calculateBitaliRemainingBalance(osh), 48);
});


