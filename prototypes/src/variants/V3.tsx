import { ControlButton, DrawerContent, OverflowNotice, Sections, StageHeader, useSetlist, useStage } from '../components/StageKit';
import { PrototypeFrame, type DemoState } from '../components/PrototypeFrame';
import { useOverflow } from '../useOverflow';
import { withLongVersion } from '../music';

export function V3({ demo }: { demo: DemoState }) {
  const setlist = useSetlist();
  const song = demo.longSong ? withLongVersion(setlist.song) : setlist.song;
  const stage = useStage(song);
  const { ref, overflowing } = useOverflow<HTMLElement>([
    song.id,
    demo.longSong,
    demo.orientation,
    stage.soundingKey,
    stage.capo,
    stage.primary,
    stage.drawerOpen,
    demo.setlist,
  ]);
  const landscape = demo.orientation === 'landscape';

  const navButton = (direction: 'prev' | 'next') => (
    <button
      type="button"
      onClick={direction === 'prev' ? setlist.prev : setlist.next}
      disabled={
        direction === 'prev'
          ? setlist.index === 0
          : setlist.index === setlist.total - 1
      }
      aria-label={
        direction === 'prev'
          ? 'Música anterior do setlist'
          : 'Próxima música do setlist'
      }
      className="flex h-11 min-w-11 items-center justify-center rounded-xl text-[22px] font-bold text-[#e7e9ee] outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166] disabled:opacity-25"
    >
      {direction === 'prev' ? '‹' : '›'}
    </button>
  );

  const capoButton = (extra = '') => (
    <ControlButton
      label={`Capo ${stage.capo}. Toque para mudar.`}
      onClick={stage.cycleCapo}
      disabled={stage.locked}
      className={extra}
    >
      <span className="flex flex-col items-center leading-none">
        <span className="text-[10px] font-semibold text-[#a6acb8]">CAPO</span>
        <span className="text-[18px] tabular-nums">{stage.capo}</span>
      </span>
    </ControlButton>
  );

  const lockButton = (extra = '') => (
    <ControlButton
      label={stage.locked ? 'Destravar controles' : 'Travar controles'}
      onClick={stage.toggleLock}
      active={stage.locked}
      className={extra}
    >
      {stage.locked ? '🔒' : '🔓'}
    </ControlButton>
  );

  return (
    <PrototypeFrame
      title="V3 · Zona do polegar"
      tagline="Controles nos cantos onde o polegar chega, não numa fileira. Transpor fica nas pontas; capo e trava no meio, longe de onde a mão apóia."
      demo={demo}
      notes={
        <>
          <strong className="text-[#f5f6f7]">O que testar:</strong> em retrato,
          − e + ficam nos cantos inferiores e capo/trava no centro. O “Mais” no
          meio abre a gaveta. Com “Veio do setlist”, anterior/próxima ficam ao
          lado do título. Em paisagem, transpor vai para a borda esquerda e
          capo/trava para a direita, com duas colunas de cifra.
        </>
      }
    >
      <div className="relative flex h-full flex-col">
        <StageHeader
          title={stage.song.title}
          soundingKey={stage.soundingKey}
          capo={stage.capo}
          shape={stage.shape}
          leading={demo.setlist ? navButton('prev') : undefined}
          trailing={demo.setlist ? navButton('next') : undefined}
        />

        <div className="flex min-h-0 flex-1">
          {landscape ? (
            <aside className="flex w-[72px] shrink-0 flex-col justify-end gap-2 border-r border-white/10 p-2">
              <ControlButton
                label="Transpor um semitom abaixo"
                onClick={() => stage.transposeBy(-1)}
                disabled={stage.locked}
                className="min-h-16"
              >
                −
              </ControlButton>
              <ControlButton
                label="Transpor um semitom acima"
                onClick={() => stage.transposeBy(1)}
                disabled={stage.locked}
                className="min-h-16"
              >
                +
              </ControlButton>
            </aside>
          ) : null}

          <main
            ref={ref}
            className="stage-scroll flex-1 px-4 py-4"
            aria-label={`${stage.song.title} no modo palco`}
          >
            <Sections
              song={stage.song}
              soundingKey={stage.soundingKey}
              primary={stage.primary}
              columns={landscape ? 2 : 1}
            />
          </main>

          {landscape ? (
            <aside className="flex w-[72px] shrink-0 flex-col justify-end gap-2 border-l border-white/10 p-2">
              <ControlButton
                label="Abrir mais opções"
                onClick={() => stage.setDrawerOpen(!stage.drawerOpen)}
                active={stage.drawerOpen}
              >
                ⋯
              </ControlButton>
              {capoButton()}
              {lockButton()}
            </aside>
          ) : null}
        </div>

        <OverflowNotice overflowing={overflowing} />

        {stage.drawerOpen ? (
          <div className={landscape ? 'absolute right-[80px] bottom-2 left-2 z-10 overflow-hidden rounded-2xl border border-white/15' : 'z-10'}>
            <DrawerContent state={stage} onClose={() => stage.setDrawerOpen(false)} />
          </div>
        ) : null}

        {!landscape ? (
          <div className="relative flex shrink-0 items-end justify-between gap-2 border-t border-white/10 px-2 pt-6 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => stage.setDrawerOpen(!stage.drawerOpen)}
              aria-expanded={stage.drawerOpen}
              aria-label={stage.drawerOpen ? 'Fechar mais opções' : 'Abrir mais opções'}
              className="absolute inset-x-0 top-0 mx-auto flex h-11 w-24 items-center justify-center text-[11px] font-bold tracking-[0.14em] text-[#a6acb8] uppercase outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166]"
            >
              {stage.drawerOpen ? 'Fechar' : 'Mais'}
            </button>
            <ControlButton
              label="Transpor um semitom abaixo"
              onClick={() => stage.transposeBy(-1)}
              disabled={stage.locked}
              className="h-16 w-20 rounded-[22px] text-[28px]"
            >
              −
            </ControlButton>
            <div className="flex items-center gap-2 pb-1">
              {capoButton('min-h-14')}
              {lockButton('min-h-14')}
            </div>
            <ControlButton
              label="Transpor um semitom acima"
              onClick={() => stage.transposeBy(1)}
              disabled={stage.locked}
              className="h-16 w-20 rounded-[22px] text-[28px]"
            >
              +
            </ControlButton>
          </div>
        ) : null}
      </div>
    </PrototypeFrame>
  );
}
