import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LibraryPage } from '../features/library/LibraryPage';

const mocks = vi.hoisted(() => ({
  toggleFavorite: vi.fn(async () => undefined),
}));

vi.mock('../features/library/useLibrary', () => ({
  useLibrary: () => ({
    songs: [
      {
        id: 'song_1',
        title: 'Música',
        artist: 'Artista',
        key: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
        capo: 2,
        favorite: false,
        tags: ['samba'],
      },
    ],
    totalCount: 1,
    loading: false,
    error: null,
    query: '',
    setQuery: vi.fn(),
    favoriteOnly: false,
    setFavoriteOnly: vi.fn(),
    toggleFavoriteOnly: vi.fn(),
    createSong: vi.fn(),
    toggleFavorite: mocks.toggleFavorite,
    refresh: vi.fn(),
  }),
}));

describe('ações da biblioteca', () => {
  it('mantém Abrir como destino único e agrupa ações secundárias', () => {
    render(
      <MemoryRouter>
        <LibraryPage />
      </MemoryRouter>,
    );

    const open = screen.getAllByRole('link', { name: /Abrir/ });
    expect(open).toHaveLength(1);
    expect(open[0].getAttribute('href')).toBe('/performance/song_1');
    expect(screen.queryByRole('link', { name: 'Música' })).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Mais ações de Música' }),
    );
    expect(screen.getByRole('link', { name: 'Editar Música' })).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Marcar Música como favorita' }),
    );
    expect(mocks.toggleFavorite).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: 'Fechar ações de Música' }),
    );
    expect(screen.queryByRole('link', { name: 'Editar Música' })).toBeNull();
  });
});
