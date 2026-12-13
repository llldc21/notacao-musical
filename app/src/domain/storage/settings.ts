import type { Settings } from '../model/types';
import { getDB } from './db';

export const DEFAULT_SETTINGS: Settings = {
  prefer: 'flat',
  primaryDisplay: 'nashville',
  minFontPx: 14,
  locked: false,
};

const SETTINGS_KEY = 'app';

export async function getSettings(): Promise<Settings> {
  const db = await getDB();
  const saved = await db.get('settings', SETTINGS_KEY);
  return saved ? { ...DEFAULT_SETTINGS, ...saved } : { ...DEFAULT_SETTINGS };
}

/** Carimbo da última gravação local dos ajustes, usado no merge da nuvem. */
export const SETTINGS_UPDATED_AT_KEY = 'settings.updatedAt';

export async function saveSettings(
  patch: Partial<Settings>,
): Promise<Settings> {
  const db = await getDB();
  const current = await getSettings();
  const saved: Settings = { ...current, ...patch };
  await db.put('settings', saved, SETTINGS_KEY);
  await db.put('meta', { key: SETTINGS_UPDATED_AT_KEY, value: Date.now() });
  return saved;
}
