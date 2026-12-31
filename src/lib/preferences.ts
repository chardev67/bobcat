import type { TipoDolarPreferido } from '../types/database';

const STORAGE_KEY_PREFIX = 'bobcat_prefs_';

export interface UserPrefs {
  defaultTipoDolar: TipoDolarPreferido;
}

const DEFAULT_PREFS: UserPrefs = {
  defaultTipoDolar: 'blue',
};

export function getUserPrefs(userId?: string): UserPrefs {
  try {
    const key = `${STORAGE_KEY_PREFIX}${userId ?? 'anon'}`;
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    const valid: TipoDolarPreferido[] = ['blue', 'oficial', 'mep'];
    const defaultTipoDolar =
      parsed.defaultTipoDolar && valid.includes(parsed.defaultTipoDolar)
        ? parsed.defaultTipoDolar
        : 'blue';
    return { defaultTipoDolar };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveUserPrefs(prefs: UserPrefs, userId?: string): void {
  try {
    const key = `${STORAGE_KEY_PREFIX}${userId ?? 'anon'}`;
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // localStorage no disponible
  }
}
