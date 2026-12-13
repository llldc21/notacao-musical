import { ControlButton, DrawerContent, OverflowNotice, Sections, StageHeader, useSetlist, useStage } from '../components/StageKit';
import { PrototypeFrame, type DemoState } from '../components/PrototypeFrame';
import { useOverflow } from '../useOverflow';
import { withLongVersion } from '../music';

export function V2({ demo }: { demo: DemoState }) {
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
  ]);
  const landscape = demo.orientation === 'landscape';

  const dock = (
    <div
      className={
        landscape
          ? 'flex w-[72px] flex-col items-center gap-2'
          : 'grid grid-cols-4 gap-2'
      }
      aria-label="Controles do palco"
    >
      <ControlButton
        label="Transpor um semitom abaixo"
        onClick={() => stage.transposeBy(-1)}
        disabled={stage.locked}
        className={landscape ? 'w-full' : ''}
      >
        −
      </ControlButton>
      <ControlButton
        label="Transpor um semitom acima"
        onClick={() => stage.transposeBy(1)}
        disabled={stage.locked}
        className={landscape ? 'w-full' : ''}
      >
        +
      </ControlButton>
      <ControlButton
        label={`Capo ${stage.capo}. Toque para mudar.`}
        onClick={stage.cycleCapo}
        disabled={stage.locked}
        className={landscape ? 'w-full' : ''}
      >
        <span className="flex flex-col items-center leading-none">
          <span className="text-[10px] font-semibold text-[#a6acb8]">CAPO</span>
          <span className="text-[18px] tabular-nums">{stage.capo}</span>
        </span>
      </ControlButton>
      <ControlButton
        label={stage.locked ? 'Destravar controles' : 'Travar controles'}
        onClick={stage.toggleLock}
        active={stage.locked}
        className={landscape ? 'w-full' : ''}
      >
        {stage.locked ? '🔒' : '🔓'}
      </ControlButton>
    </div>
  );

  return (
    <PrototypeFrame
      title="V2 · Dock flutuante"
      tagline="Cifra ocupa a tela toda. O cabeçalho vira uma faixa fina por cima e os controles ficam num dock flutuante que pode ser recolhido à gaveta."
      demo={demo}
      notes={
        <>
          <strong className="text-[#f5f6f7]">O que testar:</strong> o dock
          flutua sobre a cifra, com “Mais” no topo para abrir a gaveta. Com
          “Veio do setlist”, as setas aparecem nas bordas laterais, no meio da
          tela. Em paisagem o dock vira coluna à direita e as seções ficam em
          duas colunas. O aviso de fonte mínima aparece acima do dock quando a
          música não cabe.
        </>
      }
    >
      <div className="relative flex h-full flex-col">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-[#08090b] via-[#08090b]/85 to-transparent pb-6">
          <div className="pointer-events-auto">
            <StageHeader
              title={stage.song.title}
              soundingKey={stage.soundingKey}
              capo={stage.capo}
              shape={stage.shape}
            />
          </div>
        </div>

        <main
          ref={ref}
          className={`stage-scroll flex-1 px-4 pt-16 ${landscape ? 'pb-4 pr-24' : 'pb-32'}`}
          aria-label={`${stage.song.title} no modo palco`}
        >
          <Sections
            song={stage.song}
            soundingKey={stage.soundingKey}
            primary={stage.primary}
            columns={landscape ? 2 : 1}
          />
        </main>

        {demo.setlist ? (
          <>
            <button
              type="button"
              onClick={setlist.prev}
              disabled={setlist.index === 0}
              aria-label="Música anterior do setlist"
              className="absolute top-1/2 left-1 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#14161a]/85 text-[22px] font-bold text-[#f5f6f7] backdrop-blur outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166] disabled:opacity-25"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={setlist.next}
              disabled={setlist.index === setlist.total - 1}
              aria-label="Próxima música do setlist"
              className={`absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#14161a]/85 text-[22px] font-bold text-[#f5f6f7] backdrop-blur outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166] disabled:opacity-25 ${
                landscape ? 'right-[104px]' : 'right-1'
              }`}
            >
              ›
            </button>
          </>
        ) : null}

        <div className={landscape ? 'absolute right-2 bottom-2 z-20' : 'absolute inset-x-3 bottom-3 z-20'}>
          {overflowing ? (
            <div className="mb-2 overflow-hidden rounded-xl">
              <OverflowNotice overflowing />
            </div>
          ) : null}

          {stage.drawerOpen ? (
            <div className="mb-2 overflow-hidden rounded-2xl border border-white/15 bg-[#14161a] shadow-[0_18px_50px_rgba(0,0,0,0.5)]">
              <DrawerContent state={stage} onClose={() => stage.setDrawerOpen(false)} />
            </div>
          ) : null}

          <div className="rounded-3xl border border-white/15 bg-[#14161a]/95 p-2 shadow-[0_18px_50px_rgba(0,0,0,0.5)] backdrop-blur">
            <button
              type="button"
              onClick={() => stage.setDrawerOpen(!stage.drawerOpen)}
              aria-expanded={stage.drawerOpen}
              aria-label={stage.drawerOpen ? 'Fechar mais opções' : 'Abrir mais opções'}
              className="mx-auto mb-1 flex h-11 w-16 items-center justify-center rounded-full text-[#a6acb8] outline-none focus-visible:ring-2 focus-visible:ring-[#ffd166]"
            >
              <span className="h-1 w-8 rounded-full bg-white/25" aria-hidden="true" />
            </button>
            {dock}
          </div>
        </div>
      </div>
    </PrototypeFrame>
  );
}
