import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTelegramUsername,
  isTelegramUserAuthorized,
  parseAllowTarget,
  addAllowedTelegramUser,
  removeAllowedTelegramUser,
  isPublicDeployedOrigin,
} from './telegramAccess';
import { buildDemoSeedBundle } from '../data/demoSeedData';
import { TelegramAccessConfig } from '../types';

test('normalizeTelegramUsername strips leading @ and lowercases', () => {
  assert.equal(normalizeTelegramUsername('  @@Osiyo_Admin '), 'osiyo_admin');
  assert.equal(normalizeTelegramUsername('AliVali'), 'alivali');
});

test('isTelegramUserAuthorized allows anyone in open mode (restrictAccess = false)', () => {
  const openConfig: TelegramAccessConfig = {
    id: 'telegram_access',
    restrictAccess: false,
    ownerIds: ['1001'],
    users: [],
    updated_at: '2026-11-30T10:00:00Z',
  };
  assert.equal(isTelegramUserAuthorized(openConfig, { id: 999999, username: 'stranger' }), true);
  assert.equal(isTelegramUserAuthorized(openConfig, null), true);
});

test('isTelegramUserAuthorized enforces ownerIds, telegramId, and username in restricted mode', () => {
  const restricted: TelegramAccessConfig = {
    id: 'telegram_access',
    restrictAccess: true,
    ownerIds: ['777001'],
    users: [
      { telegramId: '555002', displayName: 'Oshpaz', role: 'staff', addedAt: '2026-11-30T10:00:00Z' },
      { username: 'kassir_ali', displayName: '@kassir_ali', role: 'manager', addedAt: '2026-11-30T10:00:00Z' },
    ],
    updated_at: '2026-11-30T10:00:00Z',
  };

  assert.equal(isTelegramUserAuthorized(restricted, { id: 777001 }), true);
  assert.equal(isTelegramUserAuthorized(restricted, { id: '555002' }), true);
  assert.equal(isTelegramUserAuthorized(restricted, { id: 123, username: 'KASSIR_ALI' }), true);
  assert.equal(isTelegramUserAuthorized(restricted, { id: 888999, username: 'unauthorized' }), false);
  assert.equal(isTelegramUserAuthorized(restricted, null), false);
});

test('parseAllowTarget parses numeric ID, @username, and replied user cleanly', () => {
  const byId = parseAllowTarget('123456789');
  assert.deepEqual(byId, { telegramId: '123456789', displayName: 'ID 123456789' });

  const byUser = parseAllowTarget('@OsiyoStaff_01');
  assert.deepEqual(byUser, { username: 'osiyostaff_01', displayName: '@osiyostaff_01' });

  const byReply = parseAllowTarget('', {
    id: 445566,
    username: 'AlisherChef',
    first_name: 'Alisher',
    last_name: 'Karimov',
  });
  assert.deepEqual(byReply, {
    telegramId: '445566',
    username: 'alisherchef',
    displayName: 'Alisher Karimov',
  });

  assert.equal(parseAllowTarget('!!'), null);
});

test('addAllowedTelegramUser and removeAllowedTelegramUser manage whitelist cleanly', () => {
  let config: TelegramAccessConfig = {
    id: 'telegram_access',
    restrictAccess: true,
    ownerIds: [],
    users: [],
    updated_at: '2026-11-30T10:00:00Z',
  };

  config = addAllowedTelegramUser(
    config,
    { telegramId: '334455', username: 'aziz', displayName: 'Aziz' },
    'admin',
    '2026-11-30T10:05:00Z'
  );
  assert.equal(config.users.length, 1);

  // Adding same user again updates instead of duplicating
  config = addAllowedTelegramUser(
    config,
    { telegramId: '334455', displayName: 'Aziz Boshliq' },
    'manager',
    '2026-11-30T10:06:00Z'
  );
  assert.equal(config.users.length, 1);
  assert.equal(config.users[0].role, 'manager');
  assert.equal(config.users[0].displayName, 'Aziz Boshliq');

  const removed = removeAllowedTelegramUser(config, '@AZIZ');
  assert.equal(removed.removedCount, 1);
  assert.equal(removed.config.users.length, 0);
});

test('isPublicDeployedOrigin rejects local and ais-dev hosts and accepts public run.app hosts', () => {
  assert.equal(isPublicDeployedOrigin('localhost:3000'), false);
  assert.equal(isPublicDeployedOrigin('127.0.0.1:3000'), false);
  assert.equal(isPublicDeployedOrigin('ais-dev-abc123.asia-southeast1.run.app'), false);
  assert.equal(isPublicDeployedOrigin('osiyo-catering-123.asia-southeast1.run.app'), true);
});

test('buildDemoSeedBundle produces consistent Manager and Oshpaz demo data', () => {
  const bundle = buildDemoSeedBundle('2026-11-30');
  const invIds = new Set(bundle.inventory.map((i) => i.id));

  assert.ok(bundle.inventory.length >= 12);
  const deficitItems = bundle.inventory.filter((i) => i.current_stock <= i.min_stock_alert);
  assert.ok(deficitItems.length >= 2, 'Demo inventory should include realistic deficit alerts');

  assert.ok(bundle.foodItems.length >= 5);
  const peresipkaTotal = bundle.foodItems.reduce((s, f) => s + (f.replate_needed || 0), 0);
  assert.ok(peresipkaTotal > 0, 'Demo food items should include an active Peresipka alert for Oshpaz KDS');

  // Verify all recipe ingredients refer to real inventory items so BOM report computes cleanly
  for (const recipe of Object.values(bundle.recipes)) {
    for (const ing of recipe.ingredients) {
      assert.ok(invIds.has(ing.ingredient_id), `Missing inventory item ${ing.ingredient_id}`);
    }
  }

  // Verify both branches, Lavka, Mahalla, and Debts exist
  const hasLavka = bundle.groupOrders.some((g) => g.channel === 'lavka');
  const hasMahalla = bundle.groupOrders.some((g) => g.channel === 'mahalla' && (g.editCount || 0) > 0);
  const hasIshonch = bundle.groupOrders.some((g) => g.branch === 'ishonch');
  const hasGroupDebt = bundle.groupOrders.some((g) => g.isDebt && !g.debtSettled);
  assert.equal(hasLavka, true);
  assert.equal(hasMahalla, true);
  assert.equal(hasIshonch, true);
  assert.equal(hasGroupDebt, true);
});
