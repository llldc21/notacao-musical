/**
 * Núcleo da sincronização offline-first, sem dependência de Supabase.
 * O IndexedDB continua sendo a fonte local; a nuvem é um espelho por id.
 *
 * Regra de merge: o maior updatedAt vence, inclusive para exclusões (a lápide
 * é uma atualização com deletedAt). Empate não move nada, para não oscilar.
 */

export interface SyncItem {
  /** Id local (ex.: song_<uuid>). */
  id: string;
  updatedAt: number;
  /** Instante da exclusão; null quando o item existe. */
  deletedAt: number | null;
  /** Conteúdo completo (Song, Setlist ou Settings); null em lápide. */
  data: unknown;
}

export interface LocalTable {
  /** Itens vivos (sem lápides). */
  list(): Promise<SyncItem[]>;
  /** Lápides locais: id -> instante da exclusão. */
  tombstones(): Promise<Record<string, number>>;
  put(item: SyncItem): Promise<void>;
  remove(id: string): Promise<void>;
  /** Guarda a versão local perdedora antes de sobrescrever. */
  saveConflict(item: SyncItem, remoteUpdatedAt: number): Promise<void>;
}

export interface RemoteTable {
  /** Inclui linhas com deleted_at preenchido. */
  list(): Promise<SyncItem[]>;
  upsert(item: SyncItem): Promise<void>;
}

export interface SyncStats {
  pushed: number;
  pulled: number;
  conflicts: number;
}

/** Impede que um ciclo obsoleto (após limpeza ou troca de conta) grave. */
export interface SyncGuard {
  isStale(): boolean;
}

export class SyncCancelledError extends Error {
  constructor() {
    super('Sincronização cancelada: o estado local mudou.');
    this.name = 'SyncCancelledError';
  }
}

export function isSyncCancelled(value: unknown): boolean {
  return value instanceof SyncCancelledError;
}

function assertFresh(guard?: SyncGuard): void {
  if (guard?.isStale()) throw new SyncCancelledError();
}

export type MergeDecision =
  | { action: 'none' }
  | { action: 'push'; item: SyncItem }
  | { action: 'pull'; item: SyncItem; conflict: boolean }
  | { action: 'pull-delete'; item: SyncItem };

function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function decideMerge(
  local: SyncItem | null,
  remote: SyncItem | null,
): MergeDecision {
  if (!local && !remote) return { action: 'none' };

  if (local && !remote) {
    // Lápide sem linha remota não tem o que apagar.
    if (local.deletedAt !== null) return { action: 'none' };
    return { action: 'push', item: local };
  }

  if (!local && remote) {
    if (remote.deletedAt !== null) return { action: 'none' };
    return { action: 'pull', item: remote, conflict: false };
  }

  const l = local as SyncItem;
  const r = remote as SyncItem;

  if (l.updatedAt > r.updatedAt) return { action: 'push', item: l };

  if (r.updatedAt > l.updatedAt) {
    if (r.deletedAt !== null) return { action: 'pull-delete', item: r };
    return {
      action: 'pull',
      item: r,
      // Não gera cópia de uma lápide nem de conteúdo idêntico.
      conflict: l.deletedAt === null && !sameData(l.data, r.data),
    };
  }

  // Empate: exclusão vence para nunca ressuscitar; empate de conteúdo não move.
  if (r.deletedAt !== null && l.deletedAt === null) {
    return { action: 'pull-delete', item: r };
  }
  if (l.deletedAt !== null && r.deletedAt === null) {
    return { action: 'push', item: l };
  }
  return { action: 'none' };
}

export async function syncTable(
  local: LocalTable,
  remote: RemoteTable,
  guard?: SyncGuard,
): Promise<SyncStats> {
  const [localItems, tombstones, remoteItems] = await Promise.all([
    local.list(),
    local.tombstones(),
    remote.list(),
  ]);

  const localMap = new Map<string, SyncItem>(
    localItems.map((item) => [item.id, item]),
  );
  for (const [id, at] of Object.entries(tombstones)) {
    if (!localMap.has(id)) {
      localMap.set(id, { id, updatedAt: at, deletedAt: at, data: null });
    }
  }
  const remoteMap = new Map<string, SyncItem>(
    remoteItems.map((item) => [item.id, item]),
  );

  const ids = new Set([...localMap.keys(), ...remoteMap.keys()]);
  const stats: SyncStats = { pushed: 0, pulled: 0, conflicts: 0 };

  for (const id of ids) {
    // A resposta remota pode chegar depois de uma limpeza: não grave nada.
    assertFresh(guard);
    const localItem = localMap.get(id) ?? null;
    const remoteItem = remoteMap.get(id) ?? null;
    const decision = decideMerge(localItem, remoteItem);

    if (decision.action === 'push') {
      assertFresh(guard);
      await remote.upsert(decision.item);
      stats.pushed += 1;
    } else if (decision.action === 'pull') {
      if (decision.conflict && localItem) {
        assertFresh(guard);
        await local.saveConflict(localItem, decision.item.updatedAt);
        stats.conflicts += 1;
      }
      assertFresh(guard);
      await local.put(decision.item);
      stats.pulled += 1;
    } else if (decision.action === 'pull-delete') {
      // A lápide remota vence uma linha viva: guarda a versão local antes de
      // apagar, como no pull normal. Lápide local não gera conflito.
      if (localItem && localItem.deletedAt === null) {
        assertFresh(guard);
        await local.saveConflict(localItem, decision.item.updatedAt);
        stats.conflicts += 1;
      }
      assertFresh(guard);
      await local.remove(id);
      stats.pulled += 1;
    }
  }

  return stats;
}

export interface SettingsSnapshot {
  data: unknown;
  updatedAt: number;
}

export type SettingsDecision =
  | { action: 'none' }
  | { action: 'push' }
  | { action: 'pull'; conflict: boolean };

export interface LocalSettingsStore {
  read(): Promise<SettingsSnapshot | null>;
  write(snapshot: SettingsSnapshot): Promise<void>;
  saveConflict(local: SettingsSnapshot, remoteUpdatedAt: number): Promise<void>;
}

export interface RemoteSettingsStore {
  read(): Promise<SettingsSnapshot | null>;
  write(snapshot: SettingsSnapshot): Promise<void>;
}

/** Sincroniza os ajustes (uma linha por usuário), guardando conflito. */
export async function syncSettings(
  local: LocalSettingsStore,
  remote: RemoteSettingsStore,
  guard?: SyncGuard,
): Promise<SyncStats> {
  const stats: SyncStats = { pushed: 0, pulled: 0, conflicts: 0 };
  const [localSnapshot, remoteSnapshot] = await Promise.all([
    local.read(),
    remote.read(),
  ]);
  assertFresh(guard);
  const decision = decideSettings(localSnapshot, remoteSnapshot);

  if (decision.action === 'push') {
    // Ajustes locais só existem com carimbo (ver saveSettings).
    if (localSnapshot) {
      assertFresh(guard);
      await remote.write(localSnapshot);
      stats.pushed += 1;
    }
  } else if (decision.action === 'pull' && remoteSnapshot) {
    if (decision.conflict && localSnapshot) {
      assertFresh(guard);
      await local.saveConflict(localSnapshot, remoteSnapshot.updatedAt);
      stats.conflicts += 1;
    }
    assertFresh(guard);
    await local.write(remoteSnapshot);
    stats.pulled += 1;
  }
  return stats;
}

/** Merge dos ajustes: existe uma linha só por usuário. */
export function decideSettings(
  local: SettingsSnapshot | null,
  remote: SettingsSnapshot | null,
): SettingsDecision {
  if (!local && !remote) return { action: 'none' };
  if (local && !remote) return { action: 'push' };
  if (!local && remote) return { action: 'pull', conflict: false };

  const l = local as SettingsSnapshot;
  const r = remote as SettingsSnapshot;
  if (l.updatedAt > r.updatedAt) return { action: 'push' };
  if (r.updatedAt > l.updatedAt) {
    return { action: 'pull', conflict: !sameData(l.data, r.data) };
  }
  return { action: 'none' };
}
