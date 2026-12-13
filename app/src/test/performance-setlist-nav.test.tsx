import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PerformancePage } from '../features/performance/PerformancePage';

vi.mock('../features/performance/PerformanceView', () => ({
  PerformanceView: () => <div data-testid="stage-content" />,
}));

vi.mock('../features/performance/usePerformance', () => ({
  usePerformance: () => ({
    song: {
      id: 'song_1',
      title: 'Música atual',
      artist: 'Artista',
      key: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
      capo: 0,
      primaryDisplay: 'nashville',
      favorite: false,
      sections: [],
    },
    soundingKey: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
    shapeKey: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
    capo: 0,
    primaryDisplay: 'nashville',
    setlistNav: {
      index: 1,
      total: 3,
      previous: { itemId: 'item_1', songId: 'song_0' },
      next: { itemId: 'item_3', songId: 'song_2' },
    },
    locked: false,
    favorite: false,
    loading: false,
    error: null,
    transpose: vi.fn(),
    setKey: vi.fn(),
    keyForSection: () => ({
      tonic: { letter: 'C', accidental: 0 },
      prefer: 'flat',
    }),
    setCapo: vi.fn(),
    togglePrimary: vi.fn(),
    toggleLock: vi.fn(),
    toggleFavorite: vi.fn(),
  }),
}));

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

describe('navegação do setlist no palco', () => {
  it('mostra Tom, Capo e Forma no cabeçalho', () => {
    render(
      <MemoryRouter initialEntries={['/performance/song_1']}>
        <Routes>
          <Route path="/performance/:songId" element={<PerformancePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Tom C')).toBeTruthy();
    expect(screen.getByText('Capo 0')).toBeTruthy();
    expect(screen.getByText('Forma C')).toBeTruthy();
  });

  it('leva ao item anterior/próximo mantendo o setlistItem', () => {
    render(
      <MemoryRouter initialEntries={['/performance/song_1?setlistItem=item_2']}>
        <Routes>
          <Route
            path="/performance/:songId"
            element={
              <>
                <PerformancePage />
                <LocationDisplay />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByTestId('location').textContent,
    ).toBe('/performance/song_1?setlistItem=item_2');

    fireEvent.click(
      screen.getByRole('button', { name: 'Próxima música do setlist' }),
    );
    expect(
      screen.getByTestId('location').textContent,
    ).toBe('/performance/song_2?setlistItem=item_3');

    fireEvent.click(
      screen.getByRole('button', { name: 'Música anterior do setlist' }),
    );
    expect(
      screen.getByTestId('location').textContent,
    ).toBe('/performance/song_0?setlistItem=item_1');
  });
});
