import test from 'node:test';
import assert from 'node:assert/strict';
import { telegramService, WebhookMessageRecord } from './telegramService';
import { Dish } from '../types';

const mockDishes: Dish[] = [
  {
    id: 'dish_osh_01',
    name: 'Toshkent To‘y Oshi',
    category: 'hot_dish',
    portion_size: 450,
    sale_price: 52000,
    calculated_cost_price: 29500,
    is_active: true,
    recipe_id: 'rec_osh_01',
    created_at: '2026-10-20',
    updated_at: '2026-10-24',
  },
  {
    id: 'dish_sezar_03',
    name: 'Klassik Sezar Salati',
    category: 'salad',
    portion_size: 250,
    sale_price: 38000,
    calculated_cost_price: 11000,
    is_active: true,
    recipe_id: 'rec_sezar_03',
    created_at: '2026-10-20',
    updated_at: '2026-10-24',
  },
];

test('convertWebhookToOrder converts parsed telegram webhook record into valid Order', () => {
  const record: WebhookMessageRecord = {
    id: 'rec_123',
    source: 'telegram',
    sender: 'Alisher Usmonov',
    senderId: 'tg_998877',
    text: '28-oktyabrga 60 kishiga to‘y oshi kerak, tel 90 111-22-33',
    parsedOrder: {
      clientName: 'Alisher Usmonov',
      phone: '+998 90 111-22-33',
      portions: 60,
      detectedDishes: ['Toshkent To‘y Oshi'],
      eventDate: '2026-10-28',
      eventTime: '13:00',
      deliveryAddress: 'Yunusobod 12',
    },
    botReply: 'Buyurtma qabul qilindi',
    chefNotificationSent: true,
    timestamp: '2026-10-25 14:00',
  };

  const order = telegramService.convertWebhookToOrder(record, mockDishes);

  assert.equal(order.client.name, 'Alisher Usmonov');
  assert.equal(order.client.phone, '+998 90 111-22-33');
  assert.equal(order.source, 'telegram');
  assert.equal(order.status, 'review_pending');
  assert.equal(order.total_portions, 60);
  assert.equal(order.final_amount, 60 * 52000);
  assert.equal(order.items[0].dish_name, 'Toshkent To‘y Oshi');
});

test('generateChefNotification builds rich telegram format with inline actions', () => {
  const dummyOrder = telegramService.convertWebhookToOrder(
    {
      id: 'rec_456',
      source: 'telegram',
      sender: 'Nargiza Karimova',
      senderId: 'tg_443322',
      text: '80 kishiga osh',
      botReply: 'Rahmat',
      chefNotificationSent: true,
      timestamp: '2026-10-25 14:00',
    },
    mockDishes
  );

  const notification = telegramService.generateChefNotification(dummyOrder);
  assert.ok(notification.header.includes('🔔'));
  assert.ok(notification.body.includes('Toshkent To‘y Oshi'));
  assert.equal(notification.inlineButtons.length, 2);
  assert.equal(notification.inlineButtons[0].action, 'chef_accept');
});

test('generateSetWebhookUrl correctly formats official Telegram Bot API setWebhook query', () => {
  const url = telegramService.generateSetWebhookUrl('123456:ABC-DEF', 'https://catering.applet.run');
  assert.equal(
    url,
    'https://api.telegram.org/bot123456:ABC-DEF/setWebhook?url=https%3A%2F%2Fcatering.applet.run%2Fapi%2Fwebhooks%2Ftelegram'
  );
});
