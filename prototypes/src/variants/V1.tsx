import { DrawerContent, ControlButton, OverflowNotice, Sections, SetlistRow, StageHeader, useSetlist, useStage } from '../components/StageKit';
import { PrototypeFrame, type DemoState } from '../components/PrototypeFrame';
import { useOverflow } from '../useOverflow';
import { withLongVersion } from '../music';

export function V1({ demo }: { demo: DemoState }) {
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

  return (
    <PrototypeFrame
      title="V1 · Barra fixa"
      tagline="O palco clássico: cabeçalho de uma linha, cifra no meio, quatro controles grandes fixos embaixo. A gaveta abre logo acima da barra."
      demo={demo}
      notes={
        <>
          <strong className="text-[#f5f6f7]">O que testar:</strong> toque em − e +,
          no capo (cada toque soma uma casa, 12 volta a 0), no cadeado, e no
          puxador “Mais” para abrir a gaveta. Ligue “Veio do setlist” para ver
          anterior/próxima. Em paisagem os controles viram uma coluna à direita
          e as seções ficam em duas colunas. A música longa força o aviso de
          fonte mínima com rolagem.
        </>
      }
    >
      <div className="relative flex h-full flex-col">
        <StageHeader
          title={stage.song.title}
          soundingKey={stage.soundingKey}
          capo={stage.capo}
          shape={stage.shape}
        />

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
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

            <OverflowNotice overflowing={overflowing} />

            {demo.setlist ? (
              <SetlistRow
                index={setlist.index}
                total={setlist.total}
                onPrev={setlist.prev}
                onNext={setlist.next}
              />
            ) : null}
          </div>

          {landscape ? (
            <aside
              className="flex w-[72px] shrink-0 flex-col justify-end gap-2 border-l border-white/10 p-2"
              aria-label="Controles do palco"
            >
              <ControlButton
                label="Abrir mais opções"
                onClick={() => stage.setDrawerOpen(!stage.drawerOpen)}
                active={stage.drawerOpen}
              >
                ⋯
              </ControlButton>
              <ControlButton
                label="Transpor um semitom abaixo"
                onClick={() => stage.transposeBy(-1)}
                disabled={stage.locked}
              >
                −
              </ControlButton>
              <ControlButton
                label="Transpor um semitom acima"
                onClick={() => stage.transposeBy(1)}
                disabled={stage.locked}
              >
                +
              </ControlButton>
              <ControlButton
                label={`Capo ${stage.capo}. Toque para mudar.`}
                onClick={stage.cycleCapo}
                disabled={stage.locked}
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
              >
                {stage.locked ? '🔒' : '🔓'}
              </ControlButton>
            </aside>
          ) : null}
        </div>

        {!landscape ? (
          <>
            <button
              type="button"
              onClick={() => stage.setDrawerOpen(!stage.drawerOpen)}
              aria-expanded={stage.drawerOpen}
              className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-white/10 bg-white/[0.03] text-[12px] font-semibold text-[#a6acb8] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ffd166]"
            >
              {stage.drawerOpen ? 'Fechar' : 'Mais'}
              <span aria-hidden="true">{stage.drawerOpen ? '▾' : '▴'}</span>
            </button>

            {stage.drawerOpen ? (
              <DrawerContent state={stage} onClose={() => stage.setDrawerOpen(false)} />
            ) : null}

            <nav
              className="grid shrink-0 grid-cols-4 gap-2 border-t border-white/10 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
              aria-label="Controles do palco"
            >
              <ControlButton
                label="Transpor um semitom abaixo"
                onClick={() => stage.transposeBy(-1)}
                disabled={stage.locked}
              >
                −
              </ControlButton>
              <ControlButton
                label="Transpor um semitom acima"
                onClick={() => stage.transposeBy(1)}
                disabled={stage.locked}
              >
                +
              </ControlButton>
              <ControlButton
                label={`Capo ${stage.capo}. Toque para mudar.`}
                onClick={stage.cycleCapo}
                disabled={stage.locked}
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
              >
                {stage.locked ? '🔒' : '🔓'}
              </ControlButton>
            </nav>
          </>
        ) : stage.drawerOpen ? (
          <div className="absolute inset-x-0 bottom-0 right-[72px] z-10">
            <DrawerContent state={stage} onClose={() => stage.setDrawerOpen(false)} />
          </div>
        ) : null}
      </div>
    </PrototypeFrame>
  );
}
