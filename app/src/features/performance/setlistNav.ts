import type { Setlist } from '../../domain/model/types';

export interface SetlistNeighbor {
  itemId: string;
  songId: string;
}

export interface SetlistNav {
  /** Posição do item atual, base 0. */
  index: number;
  total: number;
  previous: SetlistNeighbor | null;
  next: SetlistNeighbor | null;
}

/**
 * Acha o item no setlist e devolve seus vizinhos na ordem de execução.
 * A ordem salva em `item.order` é a fonte, não a ordem do array.
 */
export function findSetlistNav(
  setlists: Setlist[],
  itemId: string,
): SetlistNav | null {
  for (const setlist of setlists) {
    const items = [...setlist.items].sort((a, b) => a.order - b.order);
    const index = items.findIndex((item) => item.id === itemId);
    if (index === -1) continue;

    const neighbor = (item: (typeof items)[number]): SetlistNeighbor => ({
      itemId: item.id,
      songId: item.songId,
    });

    return {
      index,
      total: items.length,
      previous: index > 0 ? neighbor(items[index - 1]) : null,
      next: index < items.length - 1 ? neighbor(items[index + 1]) : null,
    };
  }

  return null;
}
