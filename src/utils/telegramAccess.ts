import { AllowedTelegramUser, TelegramAccessConfig } from '../types';

export function normalizeTelegramUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isTelegramUserAuthorized(
  config: TelegramAccessConfig,
  user?: { id?: string | number | null; username?: string | null } | null
): boolean {
  if (!config.restrictAccess) {
    return true;
  }
  if (!user) return false;

  const idStr = user.id !== undefined && user.id !== null ? String(user.id).trim() : '';
  const uname = user.username ? normalizeTelegramUsername(user.username) : '';

  if (idStr && config.ownerIds.includes(idStr)) {
    return true;
  }

  return config.users.some((u) => {
    if (idStr && u.telegramId && String(u.telegramId).trim() === idStr) {
      return true;
    }
    if (uname && u.username && normalizeTelegramUsername(u.username) === uname) {
      return true;
    }
    return false;
  });
}

export interface ParsedTargetUser {
  telegramId?: string;
  username?: string;
  displayName: string;
}

export function parseAllowTarget(
  rawArg: string,
  repliedUser?: {
    id?: number | string;
    username?: string;
    first_name?: string;
    last_name?: string;
  } | null
): ParsedTargetUser | null {
  if (repliedUser && repliedUser.id !== undefined) {
    const fullName = `${repliedUser.first_name || ''} ${repliedUser.last_name || ''}`.trim();
    const uname = repliedUser.username ? normalizeTelegramUsername(repliedUser.username) : undefined;
    return {
      telegramId: String(repliedUser.id),
      username: uname,
      displayName: fullName || (uname ? `@${uname}` : `ID ${repliedUser.id}`),
    };
  }

  const trimmed = rawArg.trim();
  if (!trimmed) return null;

  const token = trimmed.split(/\s+/)[0];
  if (/^-?\d{5,15}$/.test(token)) {
    return {
      telegramId: token,
      displayName: `ID ${token}`,
    };
  }

  const uname = normalizeTelegramUsername(token);
  if (/^[a-z0-9_]{3,32}$/i.test(uname)) {
    return {
      username: uname,
      displayName: `@${uname}`,
    };
  }

  return null;
}

export function addAllowedTelegramUser(
  config: TelegramAccessConfig,
  target: ParsedTargetUser,
  role: 'admin' | 'manager' | 'staff' = 'admin',
  addedAt: string = new Date().toISOString()
): TelegramAccessConfig {
  const existingIdx = config.users.findIndex((u) => {
    if (target.telegramId && u.telegramId && String(u.telegramId) === String(target.telegramId)) {
      return true;
    }
    if (target.username && u.username && normalizeTelegramUsername(u.username) === normalizeTelegramUsername(target.username)) {
      return true;
    }
    return false;
  });

  const nextUsers = [...config.users];
  if (existingIdx !== -1) {
    nextUsers[existingIdx] = {
      ...nextUsers[existingIdx],
      telegramId: target.telegramId || nextUsers[existingIdx].telegramId,
      username: target.username || nextUsers[existingIdx].username,
      displayName: target.displayName || nextUsers[existingIdx].displayName,
      role,
    };
  } else {
    const entry: AllowedTelegramUser = {
      telegramId: target.telegramId,
      username: target.username,
      displayName: target.displayName,
      role,
      addedAt,
    };
    nextUsers.push(entry);
  }

  return {
    ...config,
    users: nextUsers,
    updated_at: addedAt,
  };
}

export function removeAllowedTelegramUser(
  config: TelegramAccessConfig,
  rawQuery: string
): { config: TelegramAccessConfig; removedCount: number } {
  const cleanId = rawQuery.trim();
  const cleanUname = normalizeTelegramUsername(rawQuery);
  const before = config.users.length;
  const nextUsers = config.users.filter((u) => {
    if (cleanId && u.telegramId && String(u.telegramId) === cleanId) return false;
    if (cleanUname && u.username && normalizeTelegramUsername(u.username) === cleanUname) return false;
    return true;
  });
  return {
    config: {
      ...config,
      users: nextUsers,
      updated_at: new Date().toISOString(),
    },
    removedCount: before - nextUsers.length,
  };
}

export function isPublicDeployedOrigin(host: string): boolean {
  const h = (host || '').trim().toLowerCase();
  if (!h) return false;
  if (h.startsWith('localhost') || h.startsWith('127.0.0.1') || h.startsWith('0.0.0.0')) return false;
  if (h.startsWith('ais-dev-')) return false;
  return true;
}
