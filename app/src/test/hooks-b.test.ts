import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Key, Setlist, Song } from '../domain/model/types';
import { getDB } from '../domain/storage/db';
import { runMigrations } from '../domain/storage/migrations';
import { getSong, saveSong } from '../domain/storage/songs';
import { saveSetlist } from '../domain/storage/setlists';
import { parseToken } from '../domain/parser/line';
import { useSetlists } from '../hooks/useSetlists';
import { useSetlist } from '../features/setlist/useSetlist';
import { useEditor } from '../features/editor/useEditor';
import { usePerformance } from '../features/performance/usePerformance';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };
const D: Key = { tonic: { letter: 'D', accidental: 0 }, prefer: 'sharp' };

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: 'song_1',
    schemaVersion: 1,
    title: 'Bondade de Deus',
    artist: 'Teste',
    key: C,
    capo: 2,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [
      {
        id: 'section_1',
        name: 'PARTE',
        keyOverride: null,
        repeat: null,
        lines: [{ id: 'line_1', tokens: [parseToken('1', C)] }],
      },
    ],
    favorite: false,
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeSetlist(): Setlist {
  return {
    id: 'setlist_1',
    name: 'Culto',
    items: [
      { id: 'item_a', songId: 'song_a', order: 0, keyOverride: null, capoOverride: null },
      { id: 'item_b', songId: 'song_b', order: 1, keyOverride: null, capoOverride: null },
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

describe('useSetlists e useSetlist', () => {
  it('lista, reordena e edita setlist aberto', async () => {
    await saveSetlist(makeSetlist());

    const listHook = renderHook(() => useSetlists());
    await waitFor(() => expect(listHook.result.current.loading).toBe(false));
    expect(listHook.result.current.setlists).toHaveLength(1);

    await act(async () => {
      await listHook.result.current.reorder('setlist_1', ['item_b', 'item_a']);
    });
    expect(
      listHook.result.current.setlists[0].items.map((item) => item.id),
    ).toEqual(['item_b', 'item_a']);

    const openHook = renderHook(() => useSetlist('setlist_1'));
    await waitFor(() => expect(openHook.result.current.setlist).not.toBeNull());

    await act(async () => {
      await openHook.result.current.addSong('song_c');
    });
    const added = openHook.result.current.setlist?.items.at(-1);
    expect(added?.songId).toBe('song_c');

    await act(async () => {
      await openHook.result.current.setItemCapo(added!.id, 3);
      await openHook.result.current.setItemKey(added!.id, C);
    });
    const edited = openHook.result.current.setlist?.items.find(
      (item) => item.id === added!.id,
    );
    expect(edited?.capoOverride).toBe(3);
    expect(edited?.keyOverride?.tonic.letter).toBe('C');

    await act(async () => {
      await openHook.result.current.removeItem(added!.id);
    });
    expect(openHook.result.current.setlist?.items).toHaveLength(2);
  });

  it('renomeia e remove setlist pelo hook', async () => {
    await saveSetlist(makeSetlist());
    const { result } = renderHook(() => useSetlists());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.renameSetlist('setlist_1', 'Culto de domingo');
    });
    expect(result.current.setlists[0].name).toBe('Culto de domingo');

    await act(async () => {
      await result.current.deleteSetlist('setlist_1');
    });
    expect(result.current.setlists).toHaveLength(0);
  });
});

describe('useEditor', () => {
  it('adiciona seção, linha e token e grava no flush', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() => useEditor('song_1'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));

    act(() => result.current.addSection('REFRÃO'));
    await waitFor(() => expect(result.current.song?.sections).toHaveLength(2));

    const sectionId = result.current.song!.sections[1].id;
    act(() => result.current.addLine(sectionId));
    await waitFor(() =>
      expect(result.current.song!.sections[1].lines).toHaveLength(2),
    );

    const lineId = result.current.song!.sections[1].lines[0].id;
    act(() => result.current.addToken(sectionId, lineId, '5/7'));
    await waitFor(() =>
      expect(result.current.song!.sections[1].lines[0].tokens).toHaveLength(1),
    );

    act(() => result.current.setCapo(99));
    expect(result.current.song?.capo).toBe(2);

    act(() => result.current.setCapo(3));
    act(() => result.current.setKey(D));
    await waitFor(() => expect(result.current.song?.capo).toBe(3));

    act(() => result.current.update({ artist: 'Novo artista' }));
    await waitFor(() =>
      expect(result.current.song?.artist).toBe('Novo artista'),
    );

    await act(async () => {
      await result.current.flush();
    });

    const saved = await getSong('song_1');
    expect(saved?.sections[1].name).toBe('REFRÃO');
    expect(saved?.sections[1].lines[0].tokens[0].raw).toBe('5/7');
    expect(saved?.capo).toBe(3);
    expect(saved?.key.tonic.letter).toBe('D');
    expect(saved?.artist).toBe('Novo artista');
  });

  it('usa o tom da seção e converte acorde digitado como forma com capo', async () => {
    await saveSong(
      makeSong({ id: 'song_forma', capo: 2, chordInputMode: 'forma' }),
    );

    const { result } = renderHook(() => useEditor('song_forma'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_forma'));

    act(() => result.current.setSectionKey('section_1', D));
    await waitFor(() =>
      expect(result.current.song?.sections[0].keyOverride?.tonic.letter).toBe(
        'D',
      ),
    );

    act(() => result.current.addToken('section_1', 'line_1', 'C'));
    await waitFor(() =>
      expect(result.current.song!.sections[0].lines[0].tokens).toHaveLength(2),
    );

    const token = result.current.song!.sections[0].lines[0].tokens[1];
    expect(token.raw).toBe('C');
    // Forma C com capo 2 soa D; em D, D é o grau 1.
    expect(token.nashville?.degree).toBe(1);
  });

  it('adiciona vários tokens na mesma linha, na ordem', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() => useEditor('song_1'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));

    act(() => result.current.addTokens('section_1', 'line_1', ['4', '5', '1']));
    await waitFor(() =>
      expect(result.current.song!.sections[0].lines[0].tokens).toHaveLength(4),
    );

    let tokens = result.current.song!.sections[0].lines[0].tokens;
    expect(tokens.map((token) => token.raw)).toEqual(['1', '4', '5', '1']);
    expect(tokens.map((token) => token.nashville?.degree)).toEqual([1, 4, 5, 1]);

    // Inválido é preservado como token inválido, com o raw intacto; vazio sai.
    act(() =>
      result.current.addTokens('section_1', 'line_1', ['9(x)', ' ', '6']),
    );
    await waitFor(() =>
      expect(result.current.song!.sections[0].lines[0].tokens).toHaveLength(6),
    );

    tokens = result.current.song!.sections[0].lines[0].tokens;
    expect(tokens[4].raw).toBe('9(x)');
    expect(tokens[4].valid).toBe(false);
    expect(tokens[5].raw).toBe('6');

    await act(async () => {
      await result.current.flush();
    });
    expect((await getSong('song_1'))?.sections[0].lines[0].tokens).toHaveLength(
      6,
    );
  });

  it('expõe dirty após edição e limpa no flush', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() => useEditor('song_1'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));
    expect(result.current.dirty).toBe(false);

    act(() => result.current.addToken('section_1', 'line_1', '4'));
    expect(result.current.dirty).toBe(true);

    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.dirty).toBe(false);
  });

  it('commita rascunho e recarrega tokens do IndexedDB', async () => {
    localStorage.clear();
    await saveSong(makeSong());

    const first = renderHook(() => useEditor('song_1'));
    await waitFor(() => expect(first.result.current.song?.id).toBe('song_1'));

    act(() => first.result.current.setLineText('line_1', '4 5/7'));
    expect(first.result.current.hasPendingDrafts).toBe(true);

    await act(async () => {
      expect(await first.result.current.commitLine('line_1')).toBe(true);
    });
    await act(async () => {
      await first.result.current.save();
    });

    const saved = await getSong('song_1');
    expect(saved?.sections[0].lines[0].tokens.map((token) => token.raw)).toEqual([
      '1',
      '4',
      '5/7',
    ]);
    first.unmount();

    const second = renderHook(() => useEditor('song_1'));
    await waitFor(() =>
      expect(second.result.current.song?.sections[0].lines[0].tokens).toHaveLength(
        3,
      ),
    );
    expect(second.result.current.hasPendingDrafts).toBe(false);
  });

  it('commits concorrentes de linhas diferentes não sobrescrevem um ao outro', async () => {
    localStorage.clear();
    const base = makeSong();
    await saveSong({
      ...base,
      sections: [
        {
          ...base.sections[0],
          lines: [
            { id: 'line_1', tokens: [parseToken('1', C)] },
            { id: 'line_2', tokens: [] },
          ],
        },
      ],
    });

    const { result } = renderHook(() => useEditor('song_1'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));

    act(() => {
      result.current.setLineText('line_1', '4');
      result.current.setLineText('line_2', '5');
    });

    await act(async () => {
      await Promise.all([
        result.current.commitLine('line_1'),
        result.current.commitLine('line_2'),
      ]);
    });
    await act(async () => {
      await result.current.save();
    });

    const saved = await getSong('song_1');
    const [first, second] = saved?.sections[0].lines ?? [];
    expect(first.tokens.map((token) => token.raw)).toEqual(['1', '4']);
    expect(second.tokens.map((token) => token.raw)).toEqual(['5']);
  });
});

describe('usePerformance', () => {
  it('transpõe só a execução e calcula a forma com capo', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() => usePerformance('song_1'));
    await waitFor(() => expect(result.current.soundingKey).not.toBeNull());

    expect(result.current.capo).toBe(2);
    expect(result.current.shapeKey?.tonic).toEqual({ letter: 'B', accidental: -1 });

    act(() => result.current.transpose(2));
    expect(result.current.soundingKey?.tonic.letter).toBe('D');
    expect(result.current.shapeKey?.tonic.letter).toBe('C');

    act(() => result.current.setCapo(0));
    expect(result.current.capo).toBe(0);
    expect(result.current.shapeKey?.tonic.letter).toBe('D');

    act(() => result.current.togglePrimary());
    expect(result.current.primaryDisplay).toBe('chord');

    act(() => result.current.toggleLock());
    expect(result.current.locked).toBe(true);

    act(() => result.current.setCapo(99));
    expect(result.current.capo).toBe(0);

    act(() => result.current.toggleFavorite());
    expect(result.current.favorite).toBe(true);

    // Espera o autosave de 300 ms dentro de act para não vazar update.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });

    const saved = await getSong('song_1');
    expect(saved?.key.tonic).toEqual({ letter: 'C', accidental: 0 });
    expect(saved?.capo).toBe(2);
    expect(saved?.favorite).toBe(true);
  });
});
