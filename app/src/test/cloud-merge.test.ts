import { describe, expect, it } from 'vitest';
import { toRemoteId } from '../domain/cloud/remoteId';
import {
  decideMerge,
  decideSettings,
  type SyncItem,
} from '../domain/cloud/syncCore';

function item(
  id: string,
  updatedAt: number,
  options: { deletedAt?: number | null; data?: unknown } = {},
): SyncItem {
  return {
    id,
    updatedAt,
    deletedAt: options.deletedAt ?? null,
    data: options.data ?? { id, updatedAt, title: id },
  };
}

describe('merge por id (o mais novo vence)', () => {
  it('empurra quando só existe localmente', () => {
    expect(decideMerge(item('a', 10), null)).toEqual({
      action: 'push',
      item: item('a', 10),
    });
  });

  it('puxa quando só existe na nuvem', () => {
    const remote = item('a', 10);
    expect(decideMerge(null, remote)).toEqual({
      action: 'pull',
      item: remote,
      conflict: false,
    });
  });

  it('empurra a versão local mais nova', () => {
    expect(decideMerge(item('a', 20), item('a', 10)).action).toBe('push');
  });

  it('puxa a versão remota mais nova e sinaliza conflito', () => {
    const decision = decideMerge(item('a', 10), item('a', 20, { data: { id: 'a', updatedAt: 20, title: 'nova' } }));
    expect(decision.action).toBe('pull');
    if (decision.action === 'pull') expect(decision.conflict).toBe(true);
  });

  it('não gera conflito quando o conteúdo é igual', () => {
    const data = { id: 'a', title: 'mesma' };
    const decision = decideMerge(
      item('a', 10, { data }),
      item('a', 20, { data }),
    );
    expect(decision.action).toBe('pull');
    if (decision.action === 'pull') expect(decision.conflict).toBe(false);
  });

  it('empate não move nada', () => {
    expect(decideMerge(item('a', 10), item('a', 10)).action).toBe('none');
  });

  it('lápide remota mais nova apaga o local', () => {
    expect(decideMerge(item('a', 10), item('a', 20, { deletedAt: 20 })).action).toBe(
      'pull-delete',
    );
  });

  it('lápide local mais nova é empurrada', () => {
    const local = item('a', 30, { deletedAt: 30 });
    expect(decideMerge(local, item('a', 10))).toEqual({
      action: 'push',
      item: local,
    });
  });

  it('lápide sem linha remota não gera push', () => {
    expect(
      decideMerge(item('a', 30, { deletedAt: 30 }), null).action,
    ).toBe('none');
  });

  it('lápide remota sem cópia local não faz nada', () => {
    expect(
      decideMerge(null, item('a', 30, { deletedAt: 30 })).action,
    ).toBe('none');
  });

  it('em empate, exclusão vence para não ressuscitar', () => {
    expect(
      decideMerge(item('a', 10), item('a', 10, { deletedAt: 10 })).action,
    ).toBe('pull-delete');
  });
});

describe('merge dos ajustes', () => {
  it('empurra o mais novo e puxa com conflito o mais antigo', () => {
    expect(
      decideSettings({ data: { a: 1 }, updatedAt: 20 }, { data: { a: 2 }, updatedAt: 10 }),
    ).toEqual({ action: 'push' });

    expect(
      decideSettings({ data: { a: 1 }, updatedAt: 10 }, { data: { a: 2 }, updatedAt: 20 }),
    ).toEqual({ action: 'pull', conflict: true });
  });

  it('sem carimbo local, só puxa', () => {
    expect(decideSettings(null, { data: {}, updatedAt: 5 })).toEqual({
      action: 'pull',
      conflict: false,
    });
  });
});

describe('id remoto', () => {
  it('usa o uuid que já está no id local', () => {
    expect(toRemoteId('song_550e8400-e29b-41d4-a716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000',
    );
  });

  it('é determinístico para ids legados', () => {
    const first = toRemoteId('song_m1abc_2');
    expect(first).toBe(toRemoteId('song_m1abc_2'));
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(first).not.toBe(toRemoteId('song_outro'));
  });
});
