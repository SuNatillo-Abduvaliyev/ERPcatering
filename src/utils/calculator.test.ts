import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertUnit,
  calculateWastePercentage,
  calculateIngredientUsage,
  calculateIngredientLineCost,
  calculateDishPortionCost,
  calculateProcurementDeficit,
  generateIdempotencyKey,
  parseClientMessageToDraft,
  computeUsageVariance,
  buildKitchenUsageItemsFromProduction,
  applyUsageReportDeductionToInventory,
  evaluateInventoryExpiryStatus,
  getExpiringInventoryAlerts,
  calculateUsageReportCogs,
  computeTomorrowInventoryReadiness,
  computeFinanceKpiSummary,
  buildErpChainAlerts,
  extractTashkentDateKeyFromTimestamp,
  computeDailyManagerReport,
} from './calculator';
import {
  CashTransaction,
  Dish,
  FoodCalculatorItem,
  GroupOrder,
  InventoryItem,
  KitchenUsageReport,
  MeasurementUnit,
  ProductionForecast,
  Recipe,
} from '../types';

test('convertUnit converts kg to g, l to ml, and pack sizes cleanly', () => {
  assert.equal(convertUnit(1.5, 'kg', 'g'), 1500);
  assert.equal(convertUnit(500, 'g', 'kg'), 0.5);
  assert.equal(convertUnit(2, 'l', 'ml'), 2000);
  assert.equal(convertUnit(250, 'ml', 'l'), 0.25);
  assert.equal(convertUnit(10, 'pcs', 'pcs'), 10);
  // 2 pachka where 1 pachka = 500 g -> 1 kg
  assert.equal(convertUnit(2, 'pachka', 'kg', { pack_size: 500, pack_unit: 'g' }), 1);
});

test('calculateWastePercentage calculates cleaning and prep losses', () => {
  assert.equal(calculateWastePercentage(1200, 1000), 16.7);
  assert.equal(calculateWastePercentage(1000, 1000), 0);
  assert.equal(calculateWastePercentage(0, 0), 0);
});

test('calculateIngredientUsage scales properly based on portion count', () => {
  assert.equal(calculateIngredientUsage(2, 10, 50), 10);
  assert.equal(calculateIngredientUsage(150, 1, 100), 15000);
});

test('calculateIngredientLineCost & calculateDishPortionCost handle mixed purchase vs recipe units', () => {
  const kievRecipe: Recipe = {
    id: 'rec_kiev',
    dish_id: 'dish_kiev',
    base_portions: 1,
    ingredients: [
      { ingredient_id: 'inv_chicken', ingredient_name: 'Tovuq filesi', gross_quantity: 150, net_quantity: 150, unit: 'g', waste_percentage: 0 },
      { ingredient_id: 'inv_milk', ingredient_name: 'Sut', gross_quantity: 35, net_quantity: 35, unit: 'ml', waste_percentage: 0 },
      { ingredient_id: 'inv_salt', ingredient_name: 'Tuz', gross_quantity: 1.5, net_quantity: 1.5, unit: 'g', waste_percentage: 0 },
    ],
    preparation_instructions: 'Kotlet shakli berilib qovuriladi',
    last_updated_by: 'head_chef',
    updated_at: '2026-12-01',
  };

  const inventoryStock: Record<string, { avg_purchase_price: number; unit: MeasurementUnit }> = {
    inv_chicken: { avg_purchase_price: 50000, unit: 'kg' }, // 0.15 * 50000 = 7500
    inv_milk: { avg_purchase_price: 12000, unit: 'l' },     // 0.035 * 12000 = 420
    inv_salt: { avg_purchase_price: 4000, unit: 'kg' },     // 0.0015 * 4000 = 6
  };

  assert.equal(calculateIngredientLineCost(35, 'ml', inventoryStock.inv_milk), 420);
  assert.equal(calculateDishPortionCost(kievRecipe, inventoryStock), 7926);
});

test('calculateProcurementDeficit correctly figures out how much to buy with 5% safety buffer', () => {
  assert.equal(calculateProcurementDeficit(100, 30, 0.05), 75);
  assert.equal(calculateProcurementDeficit(50, 60, 0.05), 0);
});

test('generateIdempotencyKey generates deterministic safe keys', () => {
  const key = generateIdempotencyKey('RECEIPT', 'item-4421', '2026-10-25');
  assert.equal(key, 'RECEIPT_item-4421_2026-10-25');
});

test('parseClientMessageToDraft detects portions, dishes and phone numbers from raw text', () => {
  const msg = "Assalomu alaykum, 15-noyabrga 80 kishiga osh va sezar salat kerak edi. Telefonim: 90 123 45 67, Farhod";
  const parsed = parseClientMessageToDraft(msg);
  assert.equal(parsed.portions, 80);
  assert.equal(parsed.phone, '+998 90 123-45-67');
  assert.ok(parsed.detectedDishes.includes('Toshkent To‘y Oshi'));
  assert.ok(parsed.detectedDishes.includes('Sezar Salati'));
});

test('buildKitchenUsageItemsFromProduction scales 100 Kiyevskiy kotlet and computes variances accurately', () => {
  const dishes: Dish[] = [
    {
      id: 'dish_kiev',
      name: 'Kiyevskiy kotlet',
      category: 'hot_dish',
      portion_size: 300,
      sale_price: 55000,
      calculated_cost_price: 22000,
      is_active: true,
      recipe_id: 'rec_kiev',
      created_at: '2026-12-01',
      updated_at: '2026-12-01',
    },
  ];
  const recipes: Record<string, Recipe> = {
    rec_kiev: {
      id: 'rec_kiev',
      dish_id: 'dish_kiev',
      base_portions: 1,
      version: 2,
      ingredients: [
        { ingredient_id: 'inv_chicken', ingredient_name: 'Tovuq filesi', gross_quantity: 150, net_quantity: 150, unit: 'g', waste_percentage: 0 },
        { ingredient_id: 'inv_milk', ingredient_name: 'Sut', gross_quantity: 35, net_quantity: 35, unit: 'ml', waste_percentage: 0 },
        { ingredient_id: 'inv_potato', ingredient_name: 'Kartoshka', gross_quantity: 140, net_quantity: 140, unit: 'g', waste_percentage: 0 },
        { ingredient_id: 'inv_salt', ingredient_name: 'Tuz', gross_quantity: 1.5, net_quantity: 1.5, unit: 'g', waste_percentage: 0 },
      ],
      preparation_instructions: 'Texkarta',
      last_updated_by: 'Oshpaz',
      updated_at: '2026-12-01',
    },
  };
  const inventory: InventoryItem[] = [
    { id: 'inv_chicken', name: 'Tovuq filesi', category: 'meat', current_stock: 40, unit: 'kg', min_stock_alert: 10, avg_purchase_price: 50000 },
    { id: 'inv_milk', name: 'Sut', category: 'dairy', current_stock: 20, unit: 'l', min_stock_alert: 5, avg_purchase_price: 12000 },
    { id: 'inv_potato', name: 'Kartoshka', category: 'vegetables', current_stock: 50, unit: 'kg', min_stock_alert: 15, avg_purchase_price: 7500 },
    { id: 'inv_salt', name: 'Tuz', category: 'spices', current_stock: 1000, unit: 'g', min_stock_alert: 200, avg_purchase_price: 4 },
  ];

  const { dishSummaries, items } = buildKitchenUsageItemsFromProduction({
    producedDishes: [{ dish_id: 'dish_kiev', dish_name: 'Kiyevskiy kotlet', portions_produced: 100 }],
    dishes,
    recipes,
    inventory,
    existingEdits: {
      inv_chicken: { actual_quantity: 15.8, reason: 'Qo‘shimcha tozalash chiqindisi' },
      inv_milk: { actual_quantity: 3.2, reason: 'Sous quyuqroq tayyorlandi' },
    },
  });

  assert.equal(dishSummaries[0].recipe_version, 2);
  const chicken = items.find((i) => i.ingredient_id === 'inv_chicken')!;
  const milk = items.find((i) => i.ingredient_id === 'inv_milk')!;
  const potato = items.find((i) => i.ingredient_id === 'inv_potato')!;
  const salt = items.find((i) => i.ingredient_id === 'inv_salt')!;

  assert.equal(chicken.planned_quantity, 15);
  assert.equal(chicken.variance_status, 'over');
  assert.equal(chicken.variance_quantity, 0.8);

  assert.equal(milk.planned_quantity, 3.5);
  assert.equal(milk.variance_status, 'under');
  assert.equal(milk.variance_quantity, -0.3);

  assert.equal(potato.planned_quantity, 14);
  assert.equal(potato.variance_status, 'exact');

  assert.equal(salt.planned_quantity, 150);
  assert.equal(salt.unit, 'g');

  const varianceCheck = computeUsageVariance(10, 10);
  assert.equal(varianceCheck.variance_status, 'exact');
});

test('applyUsageReportDeductionToInventory deducts stock once and blocks duplicate approval', () => {
  const inv: InventoryItem[] = [
    { id: 'inv_chicken', name: 'Tovuq filesi', category: 'meat', current_stock: 40, unit: 'kg', min_stock_alert: 10, avg_purchase_price: 50000 },
  ];
  const report: KitchenUsageReport = {
    id: 'usage_2026-12-01',
    date: '2026-12-01',
    status: 'pending_approval',
    idempotency_key: 'USAGE_2026-12-01',
    is_stock_deducted: false,
    dishes_produced: [],
    items: [
      {
        ingredient_id: 'inv_chicken',
        ingredient_name: 'Tovuq filesi',
        planned_quantity: 15,
        actual_quantity: 15.8,
        unit: 'kg',
        variance_quantity: 0.8,
        variance_status: 'over',
        current_stock_snapshot: 40,
      },
    ],
    submitted_by_id: 'staff_chef_01',
    submitted_by_name: 'Usta Rustam',
    created_at: '2026-12-01 12:00',
    updated_at: '2026-12-01 12:00',
  };

  const first = applyUsageReportDeductionToInventory(inv, report);
  assert.equal(first.applied, true);
  assert.equal(first.updatedInventory[0].current_stock, 24.2);

  // Simulate already approved / deducted report
  const second = applyUsageReportDeductionToInventory(first.updatedInventory, {
    ...report,
    status: 'approved',
    is_stock_deducted: true,
  });
  assert.equal(second.applied, false);
  assert.equal(second.updatedInventory[0].current_stock, 24.2);
});

test('evaluateInventoryExpiryStatus & getExpiringInventoryAlerts flag expired and critical items accurately', () => {
  const items: InventoryItem[] = [
    { id: 'i1', name: 'Tovuq go‘shti', category: 'meat', current_stock: 15, unit: 'kg', min_stock_alert: 5, avg_purchase_price: 45000, expiry_date: '2026-12-03' },
    { id: 'i2', name: 'Sut', category: 'dairy', current_stock: 10, unit: 'l', min_stock_alert: 3, avg_purchase_price: 12000, expiry_date: '2026-12-06' },
    { id: 'i3', name: 'Guruch', category: 'grains', current_stock: 200, unit: 'kg', min_stock_alert: 50, avg_purchase_price: 11000, expiry_date: '2027-03-01' },
  ];

  assert.equal(evaluateInventoryExpiryStatus(items[0], '2026-12-04').status, 'expired');
  assert.equal(evaluateInventoryExpiryStatus(items[1], '2026-12-04').status, 'critical_soon');
  assert.equal(evaluateInventoryExpiryStatus(items[2], '2026-12-04').status, 'fresh');

  const alerts = getExpiringInventoryAlerts(items, '2026-12-04');
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].item.id, 'i1');
  assert.equal(alerts[1].item.id, 'i2');
});

test('computeTomorrowInventoryReadiness identifies deficits and safe balances', () => {
  const inventory: InventoryItem[] = [
    { id: 'inv_rice', name: 'Guruch', category: 'grains', current_stock: 25, unit: 'kg', min_stock_alert: 10, avg_purchase_price: 11000 },
    { id: 'inv_oil', name: 'Yog‘', category: 'oils', current_stock: 5, unit: 'l', min_stock_alert: 5, avg_purchase_price: 18000 },
  ];
  const recipes: Record<string, Recipe> = {
    rec_osh: {
      id: 'rec_osh',
      dish_id: 'dish_osh',
      base_portions: 1,
      ingredients: [
        { ingredient_id: 'inv_rice', ingredient_name: 'Guruch', gross_quantity: 120, net_quantity: 120, unit: 'g', waste_percentage: 0 },
        { ingredient_id: 'inv_oil', ingredient_name: 'Yog‘', gross_quantity: 40, net_quantity: 40, unit: 'ml', waste_percentage: 0 },
      ],
      preparation_instructions: 'Osh',
      last_updated_by: 'Oshpaz',
      updated_at: '2026-12-04',
    },
  };
  const forecast: ProductionForecast = {
    id: 'fc_1',
    date: '2026-12-05',
    day_of_week: 'Juma',
    status: 'ai_generated',
    planned_dishes: [
      {
        dish_id: 'dish_osh',
        dish_name: 'Osh',
        confirmed_order_portions: 150,
        ai_predicted_extra_portions: 50,
        chef_adjusted_portions: 200,
      },
    ],
    created_at: '2026-12-04',
  };

  const inventoryWithUnused: InventoryItem[] = [
    ...inventory,
    { id: 'inv_unused', name: 'Sarimsoq', category: 'vegetables', current_stock: 0, unit: 'kg', min_stock_alert: 5, avg_purchase_price: 20000 },
  ];
  const readiness = computeTomorrowInventoryReadiness(forecast, recipes, inventoryWithUnused);
  const oil = readiness.find((r) => r.ingredient_id === 'inv_oil')!;
  const rice = readiness.find((r) => r.ingredient_id === 'inv_rice')!;
  const unused = readiness.find((r) => r.ingredient_id === 'inv_unused')!;

  assert.equal(oil.needed_quantity, 8);
  assert.equal(oil.deficit_quantity, 3);
  assert.equal(oil.status, 'critical');

  assert.equal(rice.needed_quantity, 24);
  assert.equal(rice.remaining_after, 1);
  assert.equal(rice.status, 'low');

  assert.equal(unused.deficit_quantity, 0);
  assert.equal(unused.status, 'low');
});

test('computeFinanceKpiSummary separates cash, card, expected pending, debt, and approved COGS without double counting', () => {
  const transactions: CashTransaction[] = [
    {
      id: 'tx_tg_g1',
      idempotency_key: 'TG_g1',
      type: 'order_income',
      category: 'savdo',
      amount: 150000,
      payment_method: 'cash',
      reference_id: 'g1',
      performed_by: 'Admin',
      description: 'Zakaz #1 naqt',
      timestamp: '2026-12-04 12:00',
    },
    {
      id: 'tx_exp_1',
      idempotency_key: 'EXP_1',
      type: 'purchase_expense',
      category: 'zakup',
      amount: 100000,
      payment_method: 'cash',
      performed_by: 'Manager',
      description: 'Bozorlik',
      timestamp: '2026-12-04 08:00',
    },
  ];
  const groupOrders: GroupOrder[] = [
    {
      id: 'g1',
      orderNumber: 'Zakaz #1',
      clientPhone: '901234567',
      clientUsername: 'alisher_uz',
      paymentStatus: 'paid_cash',
      paidAmount: 150000,
      targetTime: '12:00',
      items: [],
      totalQuantity: 3,
      totalAmount: 150000,
      status: 'new',
      rawText: 'Osh 3',
      createdAt: '2026-12-04T10:00:00Z',
    },
    {
      id: 'g2',
      orderNumber: 'Zakaz #2',
      clientPhone: '909998877',
      clientUsername: 'bobur_k',
      paymentStatus: 'paid_card',
      paidAmount: 200000,
      targetTime: '12:30',
      items: [],
      totalQuantity: 4,
      totalAmount: 200000,
      status: 'new',
      rawText: 'Manti 4',
      createdAt: '2026-12-04T11:00:00Z',
    },
    {
      id: 'g3',
      orderNumber: 'Zakaz #3',
      clientPhone: '901112233',
      clientUsername: 'dilshod_m',
      paymentStatus: 'pending',
      targetTime: '13:00',
      items: [],
      totalQuantity: 2,
      totalAmount: 110000,
      status: 'new',
      rawText: 'Kfs 2',
      createdAt: '2026-12-04T11:30:00Z',
    },
    {
      id: 'g4',
      orderNumber: 'Zakaz #4',
      clientPhone: '904445566',
      clientUsername: 'farhod_debt',
      paymentStatus: 'debt',
      isDebt: true,
      debtAmount: 90000,
      debtSettled: false,
      targetTime: '13:15',
      items: [],
      totalQuantity: 2,
      totalAmount: 90000,
      status: 'new',
      rawText: 'Lagmon 2',
      createdAt: '2026-12-04T11:45:00Z',
    },
  ];
  const usageReports: KitchenUsageReport[] = [
    {
      id: 'u1',
      date: '2026-12-04',
      status: 'approved',
      idempotency_key: 'U1',
      is_stock_deducted: true,
      dishes_produced: [],
      items: [],
      total_cogs_cost: 85000,
      submitted_by_id: 'chef',
      submitted_by_name: 'Oshpaz',
      created_at: '2026-12-04',
      updated_at: '2026-12-04',
    },
  ];

  const summary = computeFinanceKpiSummary({ transactions, groupOrders, kitchenUsageReports: usageReports });
  assert.equal(summary.collectedCash, 150000); // not double counted!
  assert.equal(summary.collectedCard, 200000);
  assert.equal(summary.collectedTotal, 350000);
  assert.equal(summary.expectedPendingIncome, 110000);
  assert.equal(summary.activeDebtTotal, 90000);
  assert.equal(summary.approvedUsageCogs, 85000);
  assert.equal(summary.netCollectedProfit, 250000);
  assert.equal(summary.projectedProfitWithReceivables, 450000);

  const alerts = buildErpChainAlerts({
    dateKey: '2026-12-04',
    lastKollektivMenu: null,
    groupOrders,
    inventory: [
      { id: 'i1', name: 'Tovuq', category: 'meat', current_stock: 5, unit: 'kg', min_stock_alert: 2, avg_purchase_price: 45000, expiry_date: '2026-12-03' },
    ],
    usageReports: [],
    recipes: {},
    dishes: [],
  });
  assert.ok(alerts.some((a) => a.id === 'alert_admin_menu_missing'));
  assert.ok(alerts.some((a) => a.id === 'alert_admin_pending_payments'));
  assert.ok(alerts.some((a) => a.id === 'alert_chef_expiring_stock'));
  assert.ok(alerts.some((a) => a.id === 'alert_chef_usage_missing'));
  assert.equal(calculateUsageReportCogs([{ ingredient_id: 'i1', ingredient_name: 'Tovuq', planned_quantity: 2, actual_quantity: 2, unit: 'kg', variance_quantity: 0, variance_status: 'exact', current_stock_snapshot: 5 }], [{ id: 'i1', name: 'Tovuq', category: 'meat', current_stock: 5, unit: 'kg', min_stock_alert: 2, avg_purchase_price: 45000 }]), 90000);
});

test('extractTashkentDateKeyFromTimestamp & computeDailyManagerReport isolate Harajat, Sarf, Qoldiq, Sotuv by selected date', () => {
  // 2026-12-07T20:30:00Z is 2026-12-08 01:30 Asia/Tashkent (+05:00)
  assert.equal(extractTashkentDateKeyFromTimestamp('2026-12-07T20:30:00Z'), '2026-12-08');
  assert.equal(extractTashkentDateKeyFromTimestamp('2026-12-07 14:15'), '2026-12-07');

  const transactions: CashTransaction[] = [
    {
      id: 'tx_dec7_exp',
      idempotency_key: 'K1',
      type: 'purchase_expense',
      category: 'zakup',
      amount: 120000,
      payment_method: 'cash',
      performed_by: 'Manager',
      description: 'Go‘sht xaridi 7-dekabr',
      timestamp: '2026-12-07 09:00',
    },
    {
      id: 'tx_dec8_opex',
      idempotency_key: 'K2',
      type: 'operational_expense',
      category: 'harajat_transport',
      amount: 50000,
      payment_method: 'cash',
      performed_by: 'Manager',
      description: 'Kuryer benzini 8-dekabr',
      timestamp: '2026-12-07T21:00:00Z', // 2026-12-08 02:00 Tashkent
    },
  ];

  const groupOrders: GroupOrder[] = [
    {
      id: 'ord_dec7',
      orderNumber: 'Zakaz #10',
      branch: 'osiyo',
      channel: 'lavka',
      paymentStatus: 'paid_cash',
      paidAmount: 90000,
      clientPhone: '901112233',
      targetTime: '12:30',
      items: [{ foodId: 'food_perzola', foodName: 'Перзола (Perzola)', quantity: 2, unitPrice: 45000, totalPrice: 90000, containerType: 'single' }],
      totalQuantity: 2,
      totalAmount: 90000,
      status: 'new',
      rawText: 'Perzola 2',
      createdAt: '2026-12-07T10:00:00Z',
    },
    {
      id: 'ord_dec8',
      orderNumber: 'Zakaz #50',
      branch: 'osiyo',
      channel: 'chaka_savdo',
      paymentStatus: 'paid_card',
      paidAmount: 1125000,
      clientPhone: '990008558',
      targetTime: '13:30',
      items: [{ foodId: 'food_perzola', foodName: 'Перзола (Perzola)', quantity: 25, unitPrice: 45000, totalPrice: 1125000, containerType: 'single' }],
      totalQuantity: 25,
      totalAmount: 1125000,
      status: 'new',
      rawText: 'Perzola 25',
      createdAt: '2026-12-07T20:30:00Z', // 2026-12-08 Tashkent!
    },
  ];

  const usageReports: KitchenUsageReport[] = [
    {
      id: 'usage_dec8',
      date: '2026-12-08',
      status: 'approved',
      idempotency_key: 'U_DEC8',
      is_stock_deducted: true,
      dishes_produced: [{ dish_id: 'd1', dish_name: 'Perzola', portions_produced: 45, recipe_id: 'r1', recipe_version: 1 }],
      items: [
        {
          ingredient_id: 'inv_meat',
          ingredient_name: 'Go‘sht',
          planned_quantity: 10,
          actual_quantity: 10,
          unit: 'kg',
          variance_quantity: 0,
          variance_status: 'exact',
          current_stock_snapshot: 50,
        },
      ],
      total_cogs_cost: 420000,
      submitted_by_id: 'chef1',
      submitted_by_name: 'Bosh Oshpaz',
      created_at: '2026-12-08 18:00',
      updated_at: '2026-12-08 18:00',
    },
  ];

  const dec8Foods: FoodCalculatorItem[] = [
    {
      id: 'food_perzola',
      food_name: 'Перзола (Perzola)',
      set_planned_count: 15,
      single_planned_count: 30,
      set_excess_count: 0,
      single_excess_count: 0,
      set_sold_count: 0,
      single_sold_count: 25,
      ishonch_given_count: 0,
      mahalla_given_count: 0,
      lavka_given_count: 0,
      replate_needed: 0,
      unit_price_set: 55000,
      unit_price_single: 45000,
      is_bitali_only: false,
    },
  ];

  const dec8Report = computeDailyManagerReport({
    dateKey: '2026-12-08',
    transactions,
    groupOrders,
    kitchenUsageReports: usageReports,
    dayFoods: dec8Foods,
  });

  assert.equal(dec8Report.sales.totalOrdersCount, 1);
  assert.equal(dec8Report.sales.totalSoldPortions, 25);
  assert.equal(dec8Report.sales.collectedCard, 1125000);
  assert.equal(dec8Report.expenses.operationalExpense, 50000);
  assert.equal(dec8Report.expenses.purchaseExpense, 0);
  assert.equal(dec8Report.usage.reportStatus, 'approved');
  assert.equal(dec8Report.usage.totalCogsCost, 420000);
  assert.equal(dec8Report.remaining.totalPlannedCooked, 45);
  assert.equal(dec8Report.remaining.totalSoldOrDispatched, 25);
  assert.equal(dec8Report.remaining.totalKitchenRemaining, 20);
  assert.equal(dec8Report.remaining.netCashProfit, 1075000);

  const dec7Report = computeDailyManagerReport({
    dateKey: '2026-12-07',
    transactions,
    groupOrders,
    kitchenUsageReports: usageReports,
    dayFoods: [],
  });

  assert.equal(dec7Report.sales.totalOrdersCount, 1);
  assert.equal(dec7Report.sales.channelPortions.lavka, 2);
  assert.equal(dec7Report.sales.collectedCash, 90000);
  assert.equal(dec7Report.expenses.purchaseExpense, 120000);
  assert.equal(dec7Report.usage.reportStatus, 'none');
  // Menu yo'q bo'lsa zakazlardan manfiy qoldiq hisoblanadi
  assert.equal(dec7Report.remaining.totalKitchenRemaining, -2);
});
