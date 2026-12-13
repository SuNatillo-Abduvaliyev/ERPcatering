import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_STORAGE_KEY,
  clearStaffSession,
  CookieAdapter,
  loadStaffSession,
  saveStaffSession,
  SessionStorageAdapter,
} from './authSession';
import { UserProfile } from '../types';

function createMemoryAdapters() {
  const store = new Map<string, string>();
  const cookieJar = new Map<string, string>();

  const storage: SessionStorageAdapter = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      store.set(key, val);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };

  const cookies: CookieAdapter = {
    readCookieString: () =>
      Array.from(cookieJar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
    writeCookieString: (cookieStr) => {
      const [pair, ...attrs] = cookieStr.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) return;
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1).trim();
      const isExpired = attrs.some((a) => a.trim().toLowerCase() === 'max-age=0');
      if (isExpired || val === '') {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, val);
      }
    },
    isHttps: false,
  };

  return { store, cookieJar, storage, cookies };
}

test('Device session persistence: clean device -> login saved -> survives reload & localStorage clear -> logout clears all', () => {
  const { store, cookieJar, storage, cookies } = createMemoryAdapters();

  // 1. First visit on fresh device -> no session, login screen required
  assert.equal(loadStaffSession(storage, cookies), null);

  // 2. Manager (Alisher) logs in -> persisted in both localStorage and 1-year cookie
  const manager: UserProfile = {
    id: 'staff_manager_01',
    name: 'Alisher',
    email: 'manager@osiyocatering.uz',
    role: 'manager',
    phone: '+998 90 480-03-39',
  };
  saveStaffSession(manager, storage, cookies);
  assert.ok(store.get(AUTH_STORAGE_KEY));
  assert.ok(cookieJar.get(AUTH_STORAGE_KEY));

  // 3. Reloading on same device restores Manager without login screen
  const restoredManager = loadStaffSession(storage, cookies);
  assert.deepEqual(restoredManager, manager);

  // 4. Even if mobile webview clears localStorage, cookie restores session & re-syncs localStorage
  store.clear();
  const restoredFromCookie = loadStaffSession(storage, cookies);
  assert.deepEqual(restoredFromCookie, manager);
  assert.ok(store.get(AUTH_STORAGE_KEY));

  // 5. Explicit logout clears both localStorage and cookie -> login screen returns
  clearStaffSession(storage, cookies);
  assert.equal(store.get(AUTH_STORAGE_KEY), undefined);
  assert.equal(cookieJar.get(AUTH_STORAGE_KEY), undefined);
  assert.equal(loadStaffSession(storage, cookies), null);

  // 6. Oshpaz (Dilshod) logs in -> persisted on device with head_chef role
  const chef: UserProfile = {
    id: 'staff_chef_01',
    name: 'Dilshod',
    email: 'oshpaz@osiyocatering.uz',
    role: 'head_chef',
    phone: '+998 94 980-88-06',
  };
  saveStaffSession(chef, storage, cookies);
  assert.deepEqual(loadStaffSession(storage, cookies), chef);
});

test('Legacy demo staff names (Azizbek / Usta Rustam) in saved device sessions auto-migrate to Alisher and Dilshod', () => {
  const { storage, cookies } = createMemoryAdapters();

  saveStaffSession(
    {
      id: 'staff_manager_01',
      name: 'Azizbek (Menejer)',
      email: 'manager@osiyocatering.uz',
      role: 'manager',
      phone: '+998 90 480-03-39',
    },
    storage,
    cookies
  );
  const migratedManager = loadStaffSession(storage, cookies);
  assert.equal(migratedManager?.name, 'Alisher');

  saveStaffSession(
    {
      id: 'staff_chef_01',
      name: 'Usta Rustam (Bosh Oshpaz)',
      email: 'oshpaz@osiyocatering.uz',
      role: 'head_chef',
      phone: '+998 94 980-88-06',
    },
    storage,
    cookies
  );
  const migratedChef = loadStaffSession(storage, cookies);
  assert.equal(migratedChef?.name, 'Dilshod');
});
