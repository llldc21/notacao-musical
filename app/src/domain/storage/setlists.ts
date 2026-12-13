import type { Setlist } from '../model/types';
import { getDB } from './db';
import { recordTombstone } from './tombstones';

export async function listSetlists(): Promise<Setlist[]> {
  const db = await getDB();
  const setlists = await db.getAll('setlists');
  return setlists.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveSetlist(setlist: Setlist): Promise<Setlist> {
  const db = await getDB();
  const saved: Setlist = { ...setlist, updatedAt: Date.now() };
  await db.put('setlists', saved);
  return saved;
}

/** Renomeia mantendo o nome atual quando o texto vem vazio. */
export async function renameSetlist(
  id: string,
  name: string,
): Promise<Setlist> {
  const db = await getDB();
  const current = await db.get('setlists', id);
  if (!current) throw new Error(`Setlist não encontrado: ${id}`);

  const saved: Setlist = {
    ...current,
    name: name.trim() || current.name,
    updatedAt: Date.now(),
  };
  await db.put('setlists', saved);
  return saved;
}

export async function deleteSetlist(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('setlists', id);
  // Lápide: a nuvem precisa saber da exclusão para não trazer o setlist de volta.
  await recordTombstone('setlists', id);
}

/**
 * Reordena os itens pelos ids dados. Ids desconhecidos são ignorados e itens
 * não citados ficam no fim, na ordem anterior. O campo `order` é recalculado.
 */
export async function reorderItems(
  setlistId: string,
  orderedIds: string[],
): Promise<Setlist> {
  const db = await getDB();
  const setlist = await db.get('setlists', setlistId);
  if (!setlist) throw new Error(`Setlist não encontrado: ${setlistId}`);

  const byId = new Map(setlist.items.map((item) => [item.id, item]));
  const ordered = orderedIds.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  const cited = new Set(orderedIds);
  const remaining = setlist.items.filter((item) => !cited.has(item.id));

  const items = [...ordered, ...remaining].map((item, order) => ({
    ...item,
    order,
  }));
  const saved: Setlist = { ...setlist, items, updatedAt: Date.now() };
  await db.put('setlists', saved);
  return saved;
}
