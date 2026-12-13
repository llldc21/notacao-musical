import { describe, expect, it } from 'vitest';
import {
  syncSettings,
  syncTable,
  type LocalSettingsStore,
  type LocalTable,
  type RemoteSettingsStore,
  type RemoteTable,
  type SettingsSnapshot,
  type SyncItem,
} from '../domain/cloud/syncCore';

/** Cliente falso: guarda as linhas "remotas" em memória. */
function fakeRemote(initial: SyncItem[] = []) {
  const rows = new Map(initial.map((row) => [row.id, row]));
  const table: RemoteTable = {
    async list() {
      return [...rows.values()].map((row) => ({ ...row }));
    },
    async upsert(item) {
      rows.set(item.id, { ...item });
    },
  };
  return { table, rows };
}

function fakeLocal(initial: SyncItem[] = [], tombstones: Record<string, number> = {}) {
  const rows = new Map(initial.map((row) => [row.id, row]));
  const conflicts: { item: SyncItem; remoteUpdatedAt: number }[] = [];
  const table: LocalTable = {
    async list() {
      return [...rows.values()].map((row) => ({ ...row }));
    },
    async tombstones() {
      return tombstones;
    },
    async put(item) {
      rows.set(item.id, { ...item });
    },
    async remove(id) {
      rows.delete(id);
    },
    async saveConflict(item, remoteUpdatedAt) {
      conflicts.push({ item, remoteUpdatedAt });
    },
  };
  return { table, rows, conflicts };
}

const live = (id: string, updatedAt: number, data?: unknown): SyncItem => ({
  id,
  updatedAt,
  deletedAt: null,
  data: data ?? { id, updatedAt, title: id },
});

const dead = (id: string, updatedAt: number): SyncItem => ({
  id,
  updatedAt,
  deletedAt: updatedAt,
  data: null,
});

describe('syncTable', () => {
  it('empurra o local e puxa o remoto', async () => {
    const local = fakeLocal([live('a', 10)]);
    const remote = fakeRemote([live('b', 20)]);

    const stats = await syncTable(local.table, remote.table);

    expect(stats).toMatchObject({ pushed: 1, pulled: 1, conflicts: 0 });
    expect(remote.rows.has('a')).toBe(true);
    expect(local.rows.has('b')).toBe(true);
  });

  it('guarda a versão local perdedora antes de sobrescrever', async () => {
    const local = fakeLocal([live('a', 10, { id: 'a', title: 'antiga' })]);
    const remote = fakeRemote([live('a', 20, { id: 'a', title: 'nova' })]);

    const stats = await syncTable(local.table, remote.table);

    expect(stats.conflicts).toBe(1);
    expect(local.conflicts).toHaveLength(1);
    expect(local.conflicts[0].item.data).toEqual({ id: 'a', title: 'antiga' });
    expect(local.rows.get('a')?.data).toEqual({ id: 'a', title: 'nova' });
  });

  it('exclusão remota apaga o local e não ressuscita no próximo ciclo', async () => {
    const local = fakeLocal([live('a', 10)]);
    const remote = fakeRemote([dead('a', 20)]);

    const first = await syncTable(local.table, remote.table);
    expect(local.rows.has('a')).toBe(false);
    // A versão local viva é guardada antes de sumir.
    expect(first.conflicts).toBe(1);
    expect(local.conflicts).toHaveLength(1);
    expect(local.conflicts[0].item.data).toEqual(live('a', 10).data);

    const stats = await syncTable(local.table, remote.table);
    expect(stats).toMatchObject({ pushed: 0, pulled: 0, conflicts: 0 });
    expect(remote.rows.get('a')?.deletedAt).toBe(20);
  });

  it('não cria conflito quando a linha local já é lápide', async () => {
    const local = fakeLocal([], { a: 10 });
    const remote = fakeRemote([dead('a', 20)]);

    const stats = await syncTable(local.table, remote.table);

    expect(stats.conflicts).toBe(0);
    expect(local.conflicts).toHaveLength(0);
  });

  it('empate com lápide remota guarda o conflito antes de apagar', async () => {
    const local = fakeLocal([live('a', 20)]);
    const remote = fakeRemote([dead('a', 20)]);

    const stats = await syncTable(local.table, remote.table);

    expect(stats.conflicts).toBe(1);
    expect(local.conflicts[0].remoteUpdatedAt).toBe(20);
    expect(local.rows.has('a')).toBe(false);
  });

  it('lápide local é empurrada como exclusão', async () => {
    const local = fakeLocal([], { a: 30 });
    const remote = fakeRemote([live('a', 10)]);

    await syncTable(local.table, remote.table);

    expect(remote.rows.get('a')?.deletedAt).toBe(30);
  });

  it('uma cópia local antiga não ressuscita item apagado', async () => {
    const local = fakeLocal([live('a', 10)]);
    const remote = fakeRemote([dead('a', 20)]);

    await syncTable(local.table, remote.table);

    expect(local.rows.has('a')).toBe(false);
    expect(remote.rows.get('a')?.deletedAt).toBe(20);
  });

  it('edição local mais nova que a lápide remota vence (LWW)', async () => {
    const local = fakeLocal([live('a', 30)]);
    const remote = fakeRemote([dead('a', 20)]);

    await syncTable(local.table, remote.table);

    expect(remote.rows.get('a')).toMatchObject({ updatedAt: 30, deletedAt: null });
  });
});

function settingsStores(
  local: SettingsSnapshot | null,
  remote: SettingsSnapshot | null,
) {
  const written = { local: null as SettingsSnapshot | null, remote: null as SettingsSnapshot | null };
  const conflicts: SettingsSnapshot[] = [];
  const localStore: LocalSettingsStore = {
    async read() {
      return local;
    },
    async write(snapshot) {
      written.local = snapshot;
    },
    async saveConflict(snapshot) {
      conflicts.push(snapshot);
    },
  };
  const remoteStore: RemoteSettingsStore = {
    async read() {
      return remote;
    },
    async write(snapshot) {
      written.remote = snapshot;
    },
  };
  return { localStore, remoteStore, written, conflicts };
}

describe('syncSettings', () => {
  it('empurra os ajustes locais mais novos', async () => {
    const stores = settingsStores(
      { data: { locked: true }, updatedAt: 20 },
      { data: { locked: false }, updatedAt: 10 },
    );
    await syncSettings(stores.localStore, stores.remoteStore);
    expect(stores.written.remote).toEqual({ data: { locked: true }, updatedAt: 20 });
  });

  it('puxa os mais novos e guarda conflito', async () => {
    const stores = settingsStores(
      { data: { locked: true }, updatedAt: 10 },
      { data: { locked: false }, updatedAt: 20 },
    );
    await syncSettings(stores.localStore, stores.remoteStore);
    expect(stores.written.local).toEqual({ data: { locked: false }, updatedAt: 20 });
    expect(stores.conflicts).toHaveLength(1);
  });

  it('sem nuvem, não faz nada', async () => {
    const stores = settingsStores(null, null);
    const stats = await syncSettings(stores.localStore, stores.remoteStore);
    expect(stats).toEqual({ pushed: 0, pulled: 0, conflicts: 0 });
  });
});
