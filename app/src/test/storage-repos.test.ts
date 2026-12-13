import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Key, Setlist } from '../domain/model/types';
import { getDB } from '../domain/storage/db';
import { runMigrations } from '../domain/storage/migrations';
import {
  deleteSetlist,
  listSetlists,
  renameSetlist,
  reorderItems,
  saveSetlist,
} from '../domain/storage/setlists';
import { DEFAULT_SETTINGS, getSettings, saveSettings } from '../domain/storage/settings';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };

function makeSetlist(): Setlist {
  return {
    id: 'setlist_1',
    name: 'Culto domingo',
    items: [
      { id: 'item_a', songId: 'song_a', order: 0, keyOverride: null, capoOverride: null },
      { id: 'item_b', songId: 'song_b', order: 1, keyOverride: C, capoOverride: 2 },
      { id: 'item_c', songId: 'song_c', order: 2, keyOverride: null, capoOverride: null },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
}

beforeEach(async () => {
  const db = await getDB();
  await Promise.all([
    db.clear('songs'),
    db.clear('setlists'),
    db.clear('settings'),
    db.clear('meta'),
  ]);
  await runMigrations(db);
});

describe('setlists', () => {
  it('salva e lista setlists', async () => {
    const saved = await saveSetlist(makeSetlist());
    expect(saved.updatedAt).toBeGreaterThanOrEqual(1);

    const all = await listSetlists();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('Culto domingo');
  });

  it('reordena itens e recalcula order', async () => {
    await saveSetlist(makeSetlist());
    const reordered = await reorderItems('setlist_1', ['item_c', 'item_a', 'inexistente']);

    expect(reordered.items.map((item) => item.id)).toEqual(['item_c', 'item_a', 'item_b']);
    expect(reordered.items.map((item) => item.order)).toEqual([0, 1, 2]);
  });

  it('rejeita setlist inexistente', async () => {
    await expect(reorderItems('nope', [])).rejects.toThrow('Setlist não encontrado');
  });

  it('renomeia e remove setlist', async () => {
    await saveSetlist(makeSetlist());
    const renamed = await renameSetlist('setlist_1', 'Novo nome');
    expect(renamed.name).toBe('Novo nome');
    expect((await listSetlists())[0].name).toBe('Novo nome');

    await deleteSetlist('setlist_1');
    expect(await listSetlists()).toHaveLength(0);
  });

  it('rejeita renomear setlist inexistente', async () => {
    await expect(renameSetlist('nope', 'X')).rejects.toThrow('Setlist não encontrado');
  });
});

describe('settings', () => {
  it('devolve os padrões quando não há nada salvo', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('faz merge do patch e persiste', async () => {
    await saveSettings({ prefer: 'sharp', minFontPx: 16 });
    const settings = await getSettings();
    expect(settings.prefer).toBe('sharp');
    expect(settings.minFontPx).toBe(16);
    expect(settings.primaryDisplay).toBe(DEFAULT_SETTINGS.primaryDisplay);
  });
});
