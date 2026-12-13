import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SetlistPage } from '../features/setlist/SetlistPage';

const mocks = vi.hoisted(() => ({
  removeItem: vi.fn(async () => undefined),
}));

vi.mock('../hooks/useSetlists', () => ({
  useSetlists: () => ({
    setlists: [
      { id: 'setlist_1', name: 'Show', items: [], createdAt: 1, updatedAt: 1 },
    ],
    loading: false,
    error: null,
    refresh: vi.fn(),
    save: vi.fn(),
    renameSetlist: vi.fn(),
    deleteSetlist: vi.fn(),
  }),
}));

vi.mock('../hooks/useSongs', () => ({
  useSongs: () => ({
    songs: [
      {
        id: 'song_1',
        title: 'Música',
        artist: 'Artista',
        key: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
        capo: 0,
      },
    ],
    loading: false,
    error: null,
  }),
}));

vi.mock('../features/setlist/useSetlist', () => ({
  useSetlist: () => ({
    setlist: {
      id: 'setlist_1',
      name: 'Show',
      items: [
        {
          id: 'item_1',
          songId: 'song_1',
          order: 0,
          keyOverride: null,
          capoOverride: null,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    },
    loading: false,
    saving: false,
    error: null,
    addSong: vi.fn(),
    removeItem: mocks.removeItem,
    setItemKey: vi.fn(),
    setItemCapo: vi.fn(),
    moveItem: vi.fn(),
  }),
}));

describe('remoção de item do setlist', () => {
  beforeEach(() => {
    mocks.removeItem.mockClear();
  });

  it('pede confirmação antes de gravar a remoção', async () => {
    render(
      <MemoryRouter>
        <SetlistPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Música' }));

    expect(screen.getByText(/Remover “Música” do setlist/)).toBeTruthy();
    expect(mocks.removeItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() =>
      expect(mocks.removeItem).toHaveBeenCalledWith('item_1'),
    );
  });

  it('mostra tom e capo só depois de tocar em Ajustar', () => {
    render(
      <MemoryRouter>
        <SetlistPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.queryByLabelText('Tom')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ajustar tom e capo' }));
    expect(screen.getByLabelText('Tom')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar tom e capo' }));
    expect(screen.queryByLabelText('Tom')).toBeNull();
  });
});
