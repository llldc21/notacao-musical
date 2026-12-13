import { useState, type ReactNode } from 'react';

export interface DemoState {
  orientation: 'portrait' | 'landscape';
  setlist: boolean;
  longSong: boolean;
  setOrientation: (value: 'portrait' | 'landscape') => void;
  setSetlist: (value: boolean) => void;
  setLongSong: (value: boolean) => void;
}

export function useDemo(): DemoState {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(orientation: landscape)').matches
      ? 'landscape'
      : 'portrait',
  );
  const [setlist, setSetlist] = useState(true);
  const [longSong, setLongSong] = useState(false);
  return { orientation, setlist, longSong, setOrientation, setSetlist, setLongSong };
}

function DemoToggle({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 rounded-full border px-3.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166] ${
        active
          ? 'border-[#ffd166] bg-[#ffd166] text-[#191400]'
          : 'border-white/15 bg-white/5 text-[#e7e9ee] hover:bg-white/10'
      }`}
    >
      {children}
    </button>
  );
}

export function PrototypeFrame({
  title,
  tagline,
  demo,
  notes,
  children,
}: {
  title: string;
  tagline: string;
  demo: DemoState;
  notes: ReactNode;
  children: ReactNode;
}) {
  const landscape = demo.orientation === 'landscape';
  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-4 py-5">
      <div className="flex flex-col gap-1">
        <a
          href="#/"
          className="inline-flex min-h-11 items-center text-[14px] font-semibold text-[#ffd166] no-underline"
        >
          ‹ Hub dos protótipos
        </a>
        <h1 className="text-[24px] font-bold tracking-tight">{title}</h1>
        <p className="max-w-[65ch] text-[15px] text-[#a6acb8]">{tagline}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Controles da demonstração">
        <DemoToggle
          active={demo.orientation === 'portrait'}
          onClick={() => demo.setOrientation('portrait')}
        >
          Retrato
        </DemoToggle>
        <DemoToggle
          active={landscape}
          onClick={() => demo.setOrientation('landscape')}
        >
          Paisagem
        </DemoToggle>
        <span className="mx-1 h-6 w-px bg-white/15" aria-hidden="true" />
        <DemoToggle active={demo.setlist} onClick={() => demo.setSetlist(!demo.setlist)}>
          Veio do setlist
        </DemoToggle>
        <DemoToggle active={demo.longSong} onClick={() => demo.setLongSong(!demo.longSong)}>
          Música longa
        </DemoToggle>
      </div>

      <div className="flex justify-center">
        <div
          data-orientation={demo.orientation}
          data-testid="stage-frame"
          className={`stage-surface relative flex flex-col overflow-hidden rounded-[28px] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.55)] ${
            landscape
              ? 'h-[min(72vh,400px)] w-full max-w-[820px]'
              : 'h-[min(76vh,720px)] w-full max-w-[380px]'
          }`}
        >
          {children}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[14px] leading-relaxed text-[#c9cdd4]">
        {notes}
      </div>
    </div>
  );
}
