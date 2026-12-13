import { describe, expect, it } from 'vitest';
import type { Setlist } from '../domain/model/types';
import { findSetlistNav } from '../features/performance/setlistNav';

function item(id: string, songId: string, order: number) {
  return {
    id,
    songId,
    order,
    keyOverride: null,
    capoOverride: null,
  };
}

const setlist: Setlist = {
  id: 'setlist_1',
  name: 'Show',
  items: [item('c', 'song_c', 2), item('a', 'song_a', 0), item('b', 'song_b', 1)],
  createdAt: 1,
  updatedAt: 1,
};

describe('navegação do setlist no palco', () => {
  it('usa a ordem salva, não a ordem do array', () => {
    expect(findSetlistNav([setlist], 'b')).toEqual({
      index: 1,
      total: 3,
      previous: { itemId: 'a', songId: 'song_a' },
      next: { itemId: 'c', songId: 'song_c' },
    });
  });

  it('não tem anterior no primeiro item', () => {
    const nav = findSetlistNav([setlist], 'a');
    expect(nav?.previous).toBeNull();
    expect(nav?.next?.itemId).toBe('b');
  });

  it('não tem próxima no último item', () => {
    const nav = findSetlistNav([setlist], 'c');
    expect(nav?.next).toBeNull();
    expect(nav?.previous?.itemId).toBe('b');
  });

  it('devolve null quando o item não existe', () => {
    expect(findSetlistNav([setlist], 'missing')).toBeNull();
  });
});
