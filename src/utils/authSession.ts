import { UserProfile, UserRole } from '../types';

export const AUTH_STORAGE_KEY = 'catering_auth_staff_session';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export interface SessionStorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface CookieAdapter {
  readCookieString: () => string;
  writeCookieString: (cookie: string) => void;
  isHttps?: boolean;
}

function isValidRole(role: unknown): role is UserRole {
  return role === 'manager' || role === 'head_chef' || role === 'admin';
}

function normalizeStaffDisplayName(id: string, rawName: string): string {
  const lower = rawName.toLowerCase();
  if (id === 'staff_manager_01' && (lower.includes('azizbek') || lower.includes('demo') || !rawName.trim())) {
    return 'Alisher';
  }
  if (id === 'staff_chef_01' && (lower.includes('rustam') || lower.includes('demo') || !rawName.trim())) {
    return 'Dilshod';
  }
  return rawName;
}

export function parseStaffSessionJson(raw: string | null | undefined): UserProfile | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.trim().length > 0 &&
      typeof parsed.name === 'string' &&
      typeof parsed.email === 'string' &&
      isValidRole(parsed.role)
    ) {
      return {
        id: parsed.id,
        name: normalizeStaffDisplayName(parsed.id, parsed.name),
        email: parsed.email,
        role: parsed.role,
        phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      };
    }
  } catch {
    // Corrupted JSON is ignored safely
  }
  return null;
}

function getDefaultStorageAdapter(): SessionStorageAdapter | null {
  if (typeof globalThis !== 'undefined' && typeof (globalThis as any).localStorage !== 'undefined') {
    return (globalThis as any).localStorage;
  }
  return null;
}

function getDefaultCookieAdapter(): CookieAdapter | null {
  if (typeof document === 'undefined') return null;
  return {
    readCookieString: () => document.cookie || '',
    writeCookieString: (val: string) => {
      document.cookie = val;
    },
    isHttps: typeof window !== 'undefined' && window.location?.protocol === 'https:',
  };
}

function readCookieValue(cookieHeader: string, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    const encoded = trimmed.slice(name.length + 1);
    try {
      return decodeURIComponent(encoded);
    } catch {
      return encoded;
    }
  }
  return null;
}

/**
 * Persist authenticated staff session onto this device across reloads, closed tabs,
 * and mobile webview restarts using both localStorage and a 1-year cookie.
 */
export function saveStaffSession(
  profile: UserProfile,
  storage: SessionStorageAdapter | null = getDefaultStorageAdapter(),
  cookies: CookieAdapter | null = getDefaultCookieAdapter()
): void {
  const serialized = JSON.stringify(profile);

  if (storage) {
    try {
      storage.setItem(AUTH_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota/privacy mode errors; cookie fallback still persists
    }
  }

  if (cookies) {
    try {
      const secureFlag = cookies.isHttps ? '; Secure' : '';
      cookies.writeCookieString(
        `${AUTH_STORAGE_KEY}=${encodeURIComponent(serialized)}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax${secureFlag}`
      );
    } catch {
      // Ignore cookie write failures in restricted environments
    }
  }
}

/**
 * Restore authenticated staff session from this device.
 * Checks localStorage first and falls back to the persistent device cookie,
 * automatically re-syncing whichever storage was missing.
 */
export function loadStaffSession(
  storage: SessionStorageAdapter | null = getDefaultStorageAdapter(),
  cookies: CookieAdapter | null = getDefaultCookieAdapter()
): UserProfile | null {
  let rawStorageStr: string | null = null;
  let fromStorage: UserProfile | null = null;
  if (storage) {
    try {
      rawStorageStr = storage.getItem(AUTH_STORAGE_KEY);
      fromStorage = parseStaffSessionJson(rawStorageStr);
    } catch {
      fromStorage = null;
    }
  }

  let rawCookieStr: string | null = null;
  let fromCookie: UserProfile | null = null;
  if (cookies) {
    try {
      rawCookieStr = readCookieValue(cookies.readCookieString(), AUTH_STORAGE_KEY);
      fromCookie = parseStaffSessionJson(rawCookieStr);
    } catch {
      fromCookie = null;
    }
  }

  const resolved = fromStorage || fromCookie;
  if (!resolved) return null;

  const serializedResolved = JSON.stringify(resolved);

  // Keep both storage mechanisms synchronized (and persist migrated staff names)
  if (storage && (!fromStorage || rawStorageStr !== serializedResolved)) {
    try {
      storage.setItem(AUTH_STORAGE_KEY, serializedResolved);
    } catch {
      // Ignore
    }
  }
  if (cookies && (!fromCookie || rawCookieStr !== serializedResolved)) {
    try {
      const secureFlag = cookies.isHttps ? '; Secure' : '';
      cookies.writeCookieString(
        `${AUTH_STORAGE_KEY}=${encodeURIComponent(serializedResolved)}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax${secureFlag}`
      );
    } catch {
      // Ignore
    }
  }

  return resolved;
}

/**
 * Clear staff session from this device on explicit logout ("Chiqish").
 */
export function clearStaffSession(
  storage: SessionStorageAdapter | null = getDefaultStorageAdapter(),
  cookies: CookieAdapter | null = getDefaultCookieAdapter()
): void {
  if (storage) {
    try {
      storage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  if (cookies) {
    try {
      const secureFlag = cookies.isHttps ? '; Secure' : '';
      cookies.writeCookieString(
        `${AUTH_STORAGE_KEY}=; Max-Age=0; Path=/; SameSite=Lax${secureFlag}`
      );
    } catch {
      // Ignore
    }
  }
}
