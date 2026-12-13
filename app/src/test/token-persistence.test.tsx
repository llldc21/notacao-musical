import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Key, Song } from '../domain/model/types';
import { getDB } from '../domain/storage/db';
import { runMigrations } from '../domain/storage/migrations';
import { getSong, saveSong } from '../domain/storage/songs';
import { EditorPage } from '../features/editor/EditorPage';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };

function makeSong(): Song {
  return {
    id: 'song_persist',
    schemaVersion: 1,
    title: 'Persistência',
    artist: 'Teste',
    key: C,
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [
      {
        id: 'section_1',
        name: 'PARTE',
        keyOverride: null,
        repeat: null,
        lines: [{ id: 'line_1', tokens: [] }],
      },
    ],
    favorite: false,
    tags: [],
    createdAt: 1,
    updatedAt: 1,
  };
}

function renderEditor(songId: string) {
  const router = createMemoryRouter(
    [{ path: '/editor/:songId', element: <EditorPage /> }],
    { initialEntries: [`/editor/${songId}`] },
  );
  return render(<RouterProvider router={router} />);
}

beforeEach(async () => {
  localStorage.clear();
  const db = await getDB();
  await Promise.all([
    db.clear('songs'),
    db.clear('setlists'),
    db.clear('settings'),
    db.clear('meta'),
  ]);
  await runMigrations(db);
});

describe('persistência de tokens pela UI', () => {
  it('digita, sai da linha, salva, relê do IndexedDB e recarrega', async () => {
    await saveSong(makeSong());

    const view = renderEditor('song_persist');
    const input = await screen.findByPlaceholderText('1, 4, 5/7 ou C, F, G/B');

    fireEvent.change(input, { target: { value: '1 4 5/7' } });
    fireEvent.blur(input);

    const saveButton = await screen.findByRole('button', { name: 'Salvar' });
    fireEvent.click(saveButton);
    await screen.findByRole('button', { name: 'Salvo' });

    const saved = await getSong('song_persist');
    expect(saved?.sections[0].lines[0].tokens.map((token) => token.raw)).toEqual([
      '1',
      '4',
      '5/7',
    ]);

    view.unmount();
    renderEditor('song_persist');

    await waitFor(() =>
      expect(screen.getByLabelText('Remover token 5/7')).toBeTruthy(),
    );
  });

  it('editar uma linha não zera as outras nem a linha vazia explícita', async () => {
    const base = makeSong();
    await saveSong({
      ...base,
      sections: [
        {
          ...base.sections[0],
          lines: [
            { id: 'line_1', tokens: [] },
            {
              id: 'line_2',
              tokens: [
                {
                  id: 'token_2',
                  raw: '5',
                  source: 'nashville',
                  nashville: null,
                  valid: true,
                  error: null,
                },
              ],
              updatedAt: 5,
            },
            { id: 'line_3', tokens: [], updatedAt: 999 },
          ],
        },
      ],
    });

    renderEditor('song_persist');
    const inputs = await screen.findAllByPlaceholderText(
      '1, 4, 5/7 ou C, F, G/B',
    );
    fireEvent.change(inputs[0], { target: { value: '1 4' } });
    fireEvent.blur(inputs[0]);

    const saveButton = await screen.findByRole('button', { name: 'Salvar' });
    fireEvent.click(saveButton);
    await screen.findByRole('button', { name: 'Salvo' });

    const saved = await getSong('song_persist');
    const [first, second, third] = saved?.sections[0].lines ?? [];
    expect(first.tokens.map((token) => token.raw)).toEqual(['1', '4']);
    expect(second.tokens.map((token) => token.raw)).toEqual(['5']);
    expect(third.tokens).toEqual([]);
  });

  it('salva sozinho depois da pausa, sem tocar em Salvar', async () => {
    await saveSong(makeSong());

    renderEditor('song_persist');
    const input = await screen.findByPlaceholderText('1, 4, 5/7 ou C, F, G/B');
    fireEvent.change(input, { target: { value: '1 4' } });
    fireEvent.blur(input);

    await screen.findByRole('button', { name: 'Salvo' }, { timeout: 3000 });

    const saved = await getSong('song_persist');
    expect(saved?.sections[0].lines[0].tokens.map((token) => token.raw)).toEqual([
      '1',
      '4',
    ]);
  });

  it('protege a saída pelo histórico enquanto há rascunho', async () => {
    await saveSong(makeSong());
    const router = createMemoryRouter(
      [
        { path: '/editor/:songId', element: <EditorPage /> },
        { path: '/', element: <div>Biblioteca</div> },
      ],
      { initialEntries: ['/editor/song_persist'] },
    );
    render(<RouterProvider router={router} />);

    const input = await screen.findByPlaceholderText('1, 4, 5/7 ou C, F, G/B');
    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('link', { name: /Biblioteca/ }));

    expect(
      await screen.findByText('Sair com alterações não salvas?'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ficar' }));
    expect(router.state.location.pathname).toBe('/editor/song_persist');

    fireEvent.click(screen.getByRole('link', { name: /Biblioteca/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Sair sem salvar' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});
