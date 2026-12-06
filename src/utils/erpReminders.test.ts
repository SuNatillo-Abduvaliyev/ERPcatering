import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTashkentClockParts,
  findExpiringOrLowInventory,
  evaluateScheduledTelegramReminders,
} from './erpReminders';

test('getTashkentClockParts converts UTC to Asia/Tashkent (+5 hours)', () => {
  const utc = new Date('2026-12-06T15:10:00.000Z'); // 20:10 Tashkent
  const parts = getTashkentClockParts(utc);
  assert.equal(parts.dateKey, '2026-12-06');
  assert.equal(parts.hour, 20);
  assert.equal(parts.minute, 10);
});

test('evaluateScheduledTelegramReminders emits 20:00 menu reminder when Kollektiv menu is missing and deduplicates within same day', () => {
  const firstRun = evaluateScheduledTelegramReminders({
    tashkentDateKey: '2026-12-06',
    tashkentHour: 20,
    tashkentMinute: 5,
    lastKollektivMenu: null,
    foodItems: [],
    groupOrders: [],
    inventory: [],
    usageReports: [],
    alreadySentKeys: [],
  });

  assert.equal(firstRun.some((r) => r.id === 'admin_evening_menu'), true);

  const secondRun = evaluateScheduledTelegramReminders({
    tashkentDateKey: '2026-12-06',
    tashkentHour: 21,
    tashkentMinute: 0,
    lastKollektivMenu: null,
    foodItems: [],
    groupOrders: [],
    inventory: [],
    usageReports: [],
    alreadySentKeys: firstRun.map((r) => r.dedupKey),
  });

  assert.equal(secondRun.some((r) => r.id === 'admin_evening_menu'), false);
});

test('evaluateScheduledTelegramReminders catches menu discrepancy, pending payments, chef missing usage report, and manager approval', () => {
  const reminders = evaluateScheduledTelegramReminders({
    tashkentDateKey: '2026-12-06',
    tashkentHour: 18,
    tashkentMinute: 0,
    lastKollektivMenu: {
      success: true,
      dateKey: '2026-12-06',
      items: [],
      soup_count: 50,
      discrepancies: [
        'Kievskiy: Set(100) + Bit(50) = 150 ≠ Itogo(140)',
      ],
      summaryText: 'Test menu',
      rawText: '...',
    },
    foodItems: [
      {
        id: 'f1',
        food_name: 'Kievskiy',
        set_planned_count: 100,
        single_planned_count: 50,
        set_sold_count: 0,
        single_sold_count: 0,
        set_excess_count: 0,
        single_excess_count: 0,
        replate_needed: 0,
        ishonch_given_count: 0,
        mahalla_given_count: 0,
        lavka_given_count: 0,
        is_bitali_only: false,
        unit_price_set: 55000,
        unit_price_single: 45000,
      },
    ],
    groupOrders: [
      {
        id: 'go_1',
        orderNumber: '#101',
        clientPhone: '+998901234567',
        branch: 'osiyo',
        channel: 'chaka_savdo',
        items: [{ foodId: 'f1', foodName: 'Kievskiy', containerType: 'set', quantity: 2, unitPrice: 55000, totalPrice: 110000 }],
        totalQuantity: 2,
        totalAmount: 110000,
        targetTime: '12:00',
        status: 'new',
        paymentStatus: 'pending',
        createdAt: '2026-12-06 10:00',
        rawText: '2 set kievskiy',
      },
    ],
    inventory: [
      {
        id: 'inv_1',
        name: 'Sut',
        category: 'dairy',
        current_stock: 2,
        unit: 'l',
        min_stock_alert: 5,
        avg_purchase_price: 8000,
        last_received_at: '2026-12-01',
        expiry_date: '2026-12-07',
      },
    ],
    usageReports: [],
    alreadySentKeys: [],
  });

  const ids = new Set(reminders.map((r) => r.id));
  assert.equal(ids.has('admin_menu_discrepancy'), true);
  assert.equal(ids.has('admin_pending_payments'), true);
  assert.equal(ids.has('chef_evening_usage'), true);
  assert.equal(ids.has('chef_expiring_stock'), true);
  assert.equal(ids.has('manager_low_stock'), true);
  assert.equal(ids.has('manager_pending_approval'), false);
});

test('findExpiringOrLowInventory classifies expired and expiringSoon accurately', () => {
  const result = findExpiringOrLowInventory(
    [
      {
        id: 'i1',
        name: 'Qaymoq',
        category: 'dairy',
        current_stock: 10,
        unit: 'l',
        min_stock_alert: 5,
        avg_purchase_price: 25000,
        last_received_at: '2026-12-01',
        expiry_date: '2026-12-05',
      },
      {
        id: 'i2',
        name: 'Tvorog',
        category: 'dairy',
        current_stock: 1,
        unit: 'kg',
        min_stock_alert: 3,
        avg_purchase_price: 30000,
        last_received_at: '2026-12-04',
        expiry_date: '2026-12-08',
      },
    ],
    '2026-12-06'
  );

  assert.equal(result.expired.length, 1);
  assert.equal(result.expired[0].id, 'i1');
  assert.equal(result.expiringSoon.length, 1);
  assert.equal(result.expiringSoon[0].id, 'i2');
  assert.equal(result.lowStock.length, 1);
  assert.equal(result.lowStock[0].id, 'i2');
});
