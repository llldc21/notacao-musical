import { useEffect, useState, type ReactNode } from 'react';
import {
  SONGS,
  chordOf,
  nashvilleOf,
  shapeKey,
  transposeKey,
  type Song,
  type Token,
} from '../music';

export type Primary = 'nashville' | 'chord';

export interface StageState {
  song: Song;
  soundingKey: string;
  shape: string;
  capo: number;
  transpose: number;
  locked: boolean;
  favorite: boolean;
  primary: Primary;
  drawerOpen: boolean;
  transposeBy: (semitones: number) => void;
  cycleCapo: () => void;
  toggleLock: () => void;
  toggleFavorite: () => void;
  togglePrimary: () => void;
  setDrawerOpen: (open: boolean) => void;
}

export function useStage(song: Song): StageState {
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(song.capo);
  const [locked, setLocked] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [primary, setPrimary] = useState<Primary>('nashville');
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setTranspose(0);
    setCapo(song.capo);
    setFavorite(false);
    setDrawerOpen(false);
  }, [song.id, song.capo]);

  const soundingKey = transposeKey(song.key, transpose);

  return {
    song,
    soundingKey,
    shape: shapeKey(soundingKey, capo),
    capo,
    transpose,
    locked,
    favorite,
    primary,
    drawerOpen,
    transposeBy: (semitones) => setTranspose((value) => value + semitones),
    cycleCapo: () => setCapo((value) => (value + 1) % 13),
    toggleLock: () => setLocked((value) => !value),
    toggleFavorite: () => setFavorite((value) => !value),
    togglePrimary: () =>
      setPrimary((value) => (value === 'nashville' ? 'chord' : 'nashville')),
    setDrawerOpen,
  };
}

export function Chip({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'accent';
}) {
  return (
    <span
      className={`inline-flex h-7 items-center rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap tabular-nums ${
        tone === 'accent'
          ? 'bg-[#ffd166]/15 text-[#ffd166]'
          : 'bg-white/10 text-[#e7e9ee]'
      }`}
    >
      {children}
    </span>
  );
}

export function StageHeader({
  title,
  soundingKey,
  capo,
  shape,
  leading,
  trailing,
}: {
  title: string;
  soundingKey: string;
  capo: number;
  shape: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-white/10 px-3">
      {leading}
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">
        {title}
      </h1>
      <div className="flex shrink-0 items-center gap-1.5">
        <Chip>Tom {soundingKey}</Chip>
        <Chip tone="accent">{capo > 0 ? `Capo ${capo}` : 'Sem capo'}</Chip>
        {capo > 0 ? (
          <span className="hidden text-[12px] text-[#a6acb8] sm:inline">
            forma {shape}
          </span>
        ) : null}
      </div>
      {trailing}
    </header>
  );
}

function Chord({ token, keyName, primary }: { token: Token; keyName: string; primary: Primary }) {
  const nashville = nashvilleOf(token);
  const chord = chordOf(token, keyName);
  const main = primary === 'nashville' ? nashville : chord;
  const sub = primary === 'nashville' ? chord : nashville;

  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="chord-primary text-[30px] leading-none">{main}</span>
      <span className="chord-secondary text-[18px] leading-none">{sub}</span>
    </span>
  );
}

export function Sections({
  song,
  soundingKey,
  primary,
  columns = 1,
}: {
  song: Song;
  soundingKey: string;
  primary: Primary;
  columns?: 1 | 2;
}) {
  return (
    <div className={columns === 2 ? 'grid grid-cols-2 gap-x-6 gap-y-5' : 'flex flex-col gap-5'}>
      {song.sections.map((section) => (
        <section key={section.id} className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-bold tracking-[0.14em] text-[#a6acb8] uppercase">
              {section.name}
            </h2>
            {section.repeat && section.repeat > 1 ? (
              <span className="rounded-full bg-[#ffd166]/15 px-1.5 py-0.5 text-[12px] font-bold text-[#ffd166]">
                {section.repeat}x
              </span>
            ) : null}
          </div>
          {section.lines.map((tokens, index) => (
            <div key={index} className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
              {tokens.map((token) => (
                <Chord key={token.id} token={token} keyName={soundingKey} primary={primary} />
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function OverflowNotice({ overflowing }: { overflowing: boolean }) {
  if (!overflowing) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 border-t border-[#ffd166]/25 bg-[#ffd166]/10 px-3 py-1.5 text-[13px] font-semibold text-[#ffd166]"
    >
      Fonte mínima 20px · role para ver o resto
      <span aria-hidden="true">↓</span>
    </div>
  );
}

export function ControlButton({
  label,
  onClick,
  active = false,
  disabled = false,
  className = '',
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled}
      className={`flex min-h-14 min-w-14 items-center justify-center rounded-2xl border text-[15px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166] focus-visible:ring-offset-2 focus-visible:ring-offset-[#08090b] disabled:opacity-35 ${
        active
          ? 'border-[#ffd166] bg-[#ffd166] text-[#191400]'
          : 'border-white/15 bg-white/8 text-[#f5f6f7] hover:bg-white/14 active:bg-white/20'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function DrawerContent({
  state,
  onClose,
  showForma = true,
}: {
  state: StageState;
  onClose: () => void;
  showForma?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-white/10 bg-[#14161a] px-3 pt-3 pb-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-bold tracking-[0.12em] text-[#a6acb8] uppercase">
          Mais
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-[14px] font-semibold text-[#a6acb8] outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166]"
          aria-label="Fechar gaveta"
        >
          Fechar
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <ControlButton
          label={state.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          active={state.favorite}
          onClick={state.toggleFavorite}
          className="min-h-14"
        >
          {state.favorite ? '★ Favorita' : '☆ Favoritar'}
        </ControlButton>
        <ControlButton
          label="Alternar qual forma fica grande"
          onClick={state.togglePrimary}
          disabled={state.locked}
          className="min-h-14"
        >
          {state.primary === 'nashville' ? 'Número grande' : 'Acorde grande'}
        </ControlButton>
      </div>

      {showForma ? (
        <p className="text-[13px] text-[#a6acb8]">
          Tom {state.soundingKey} · Capo {state.capo} · Forma {state.shape}
        </p>
      ) : null}
    </div>
  );
}

export function SetlistRow({
  index,
  total,
  onPrev,
  onNext,
}: {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="grid shrink-0 grid-cols-2 border-t border-white/10">
      <button
        type="button"
        onClick={onPrev}
        disabled={index === 0}
        aria-label="Música anterior do setlist"
        className="flex min-h-11 items-center justify-center gap-1 text-[14px] font-semibold text-[#e7e9ee] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ffd166] disabled:opacity-30"
      >
        ‹ Anterior
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={index === total - 1}
        aria-label="Próxima música do setlist"
        className="flex min-h-11 items-center justify-center gap-1 border-l border-white/10 text-[14px] font-semibold text-[#e7e9ee] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ffd166] disabled:opacity-30"
      >
        Próxima ›
      </button>
    </div>
  );
}

export function useSetlist(initial = 0) {
  const [index, setIndex] = useState(initial);
  return {
    index,
    total: SONGS.length,
    song: SONGS[index],
    prev: () => setIndex((value) => Math.max(0, value - 1)),
    next: () => setIndex((value) => Math.min(SONGS.length - 1, value + 1)),
  };
}
