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
    id: 'song_rename',
    schemaVersion: 1,
    title: 'Renomear',
    artist: 'Teste',
    key: C,
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    favorite: false,
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    sections: [
      {
        id: 'section_1',
        name: 'PARTE',
        keyOverride: null,
        repeat: null,
        lines: [{ id: 'line_1', tokens: [] }],
      },
    ],
  };
}

function renderEditor(songId: string) {
  const router = createMemoryRouter(
    [{ path: '/editor/:songId', element: <EditorPage /> }],
    { initialEntries: [`/editor/${songId}`] },
  );
  return render(<RouterProvider router={router} />);
}

async function openRename(currentName = 'PARTE') {
  fireEvent.click(
    await screen.findByRole('button', {
      name: `Renomear seção ${currentName}`,
    }),
  );
  return screen.findByLabelText(`Novo nome da seção ${currentName}`);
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

describe('renomear seção no editor', () => {
  it('salva no Enter e no blur, e persiste pelo autosave', async () => {
    await saveSong(makeSong());
    renderEditor('song_rename');

    let input = await openRename();
    fireEvent.change(input, { target: { value: 'Refrão 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(
      screen.getByRole('button', { name: 'Renomear seção Refrão 2' }),
    ).toBe(document.activeElement);
    await screen.findByRole('heading', { name: 'Refrão 2' });
    expect(screen.queryByLabelText(/Novo nome da seção/)).toBeNull();
    await waitFor(
      async () =>
        expect((await getSong('song_rename'))?.sections[0].name).toBe(
          'Refrão 2',
        ),
      { timeout: 3000 },
    );

    input = await openRename('Refrão 2');
    fireEvent.change(input, { target: { value: 'Ponte' } });
    fireEvent.blur(input);

    // Blur não força o foco de volta ao gatilho.
    expect(
      screen.getByRole('button', { name: 'Renomear seção Ponte' }),
    ).not.toBe(document.activeElement);
    await screen.findByRole('heading', { name: 'Ponte' });
    await waitFor(
      async () =>
        expect((await getSong('song_rename'))?.sections[0].name).toBe('Ponte'),
      { timeout: 3000 },
    );
  });

  it('cancela no Esc sem alterar o nome', async () => {
    await saveSong(makeSong());
    renderEditor('song_rename');

    const input = await openRename();
    fireEvent.change(input, { target: { value: 'Não salvar' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(
      screen.getByRole('button', { name: 'Renomear seção PARTE' }),
    ).toBe(document.activeElement);
    await screen.findByRole('heading', { name: 'PARTE' });
    expect(screen.queryByLabelText(/Novo nome da seção/)).toBeNull();
    expect((await getSong('song_rename'))?.sections[0].name).toBe('PARTE');
  });

  it('nome vazio ou só espaços mantém o nome antigo', async () => {
    await saveSong(makeSong());
    renderEditor('song_rename');

    const input = await openRename();
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await screen.findByRole('heading', { name: 'PARTE' });
    expect((await getSong('song_rename'))?.sections[0].name).toBe('PARTE');
  });

  it('permite nomes repetidos', async () => {
    const base = makeSong();
    await saveSong({
      ...base,
      sections: [
        base.sections[0],
        {
          ...base.sections[0],
          id: 'section_2',
          lines: [{ id: 'line_2', tokens: [] }],
        },
      ],
    });
    renderEditor('song_rename');

    // As duas seções passam a ter o mesmo nome: permitido, sem bloqueio.
    for (let renamed = 1; renamed <= 2; renamed += 1) {
      const [button] = await screen.findAllByRole('button', {
        name: 'Renomear seção PARTE',
      });
      fireEvent.click(button);
      const input = await screen.findByLabelText('Novo nome da seção PARTE');
      fireEvent.change(input, { target: { value: 'Refrão' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() =>
        expect(screen.getAllByRole('heading', { name: 'Refrão' })).toHaveLength(
          renamed,
        ),
      );
    }
  });
});
