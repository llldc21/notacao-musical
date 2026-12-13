import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../ui/components/EmptyState';
import { keyToName } from '../../ui/lib/keys';
import { PerformanceView } from './PerformanceView';
import { usePerformance } from './usePerformance';
import styles from './PerformancePage.module.css';

export function PerformancePage() {
  const { songId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [capoOpen, setCapoOpen] = useState(false);
  const setlistItemId = searchParams.get('setlistItem') ?? undefined;
  const {
    song,
    soundingKey,
    shapeKey,
    capo,
    primaryDisplay,
    setlistNav,
    locked,
    loading,
    error,
    transpose,
    setCapo,
    keyForSection,
    togglePrimary,
    toggleLock,
    favorite,
    toggleFavorite,
  } = usePerformance(songId ?? null, setlistItemId);

  const goToSetlistItem = (targetSongId: string, targetItemId: string) => {
    setDrawerOpen(false);
    navigate(`/performance/${targetSongId}?setlistItem=${targetItemId}`);
  };

  if (!song) {
    return (
      <div className={styles.page} data-theme="stage">
        <header className={styles.header}>
          <Link
            to="/"
            className={styles.back}
            aria-label="Voltar para a biblioteca"
          >
            ‹
          </Link>
          <h1 className={styles.songTitle}>Modo palco</h1>
        </header>

        {error ? (
          <div className={styles.banner} role="alert">
            Erro ao carregar música: {error.message}
          </div>
        ) : null}

        {loading ? (
          <p className={styles.status} aria-live="polite">
            Carregando música…
          </p>
        ) : (
          <EmptyState
            icon="♪"
            title="Música não encontrada"
            description="Ela pode ter sido removida ou o link está incorreto."
            action={
              <Link to="/" className={styles.emptyAction}>
                Voltar à biblioteca
              </Link>
            }
          />
        )}
      </div>
    );
  }

  const sounding = soundingKey ?? song.key;
  const shape = shapeKey ?? sounding;

  return (
    <div className={styles.page} data-theme="stage">
      <header className={styles.header}>
        <Link
          to="/"
          className={styles.back}
          aria-label="Voltar para a biblioteca"
        >
          ‹
        </Link>
        <h1 className={styles.songTitle} title={song.title}>
          {song.title}
        </h1>
        <div className={styles.headerMeta}>
          <span className={styles.keyBadge}>Tom {keyToName(sounding)}</span>
          <span className={styles.keyBadge}>Capo {capo}</span>
          <span className={styles.keyBadge}>Forma {keyToName(shape)}</span>
        </div>
      </header>

      {error ? (
        <div className={styles.banner} role="alert">
          Erro ao carregar ou salvar: {error.message}
        </div>
      ) : null}

      <div className={styles.body}>
        <div className={styles.mainColumn}>
          <PerformanceView
            song={song}
            soundingKey={sounding}
            keyForSection={keyForSection}
            primaryDisplay={primaryDisplay}
          />

          {setlistNav ? (
            <div className={styles.setlistNav} aria-label="Navegação do setlist">
              <button
                type="button"
                className={styles.setlistButton}
                onClick={() => {
                  if (setlistNav.previous) {
                    goToSetlistItem(
                      setlistNav.previous.songId,
                      setlistNav.previous.itemId,
                    );
                  }
                }}
                disabled={!setlistNav.previous}
                aria-label="Música anterior do setlist"
              >
                ‹ Anterior
              </button>
              <span className={styles.setlistCount} aria-live="polite">
                {setlistNav.index + 1}/{setlistNav.total}
              </span>
              <button
                type="button"
                className={styles.setlistButton}
                onClick={() => {
                  if (setlistNav.next) {
                    goToSetlistItem(
                      setlistNav.next.songId,
                      setlistNav.next.itemId,
                    );
                  }
                }}
                disabled={!setlistNav.next}
                aria-label="Próxima música do setlist"
              >
                Próxima ›
              </button>
            </div>
          ) : null}

          {drawerOpen ? (
            <div
              className={styles.drawer}
              role="region"
              aria-label="Mais controles"
            >
              <div className={styles.drawerActions}>
                <button
                  type="button"
                  className={styles.drawerButton}
                  onClick={toggleFavorite}
                  aria-pressed={favorite}
                  aria-label={
                    favorite
                      ? 'Tirar dos favoritos'
                      : 'Adicionar aos favoritos'
                  }
                >
                  {favorite ? '★ Favorita' : '☆ Favoritar'}
                </button>
                <button
                  type="button"
                  className={styles.drawerButton}
                  onClick={togglePrimary}
                  disabled={locked}
                  aria-label="Alternar qual forma fica grande"
                >
                  {primaryDisplay === 'nashville'
                    ? 'Número grande'
                    : 'Acorde grande'}
                </button>
              </div>
              <p className={styles.drawerMeta}>
                Tom {keyToName(sounding)} · Capo {capo} · Forma{' '}
                {keyToName(shape)}
              </p>
            </div>
          ) : null}
        </div>

        <nav className={styles.controls} aria-label="Controles do palco">
          <button
            type="button"
            className={styles.control}
            onClick={() => transpose(-1)}
            disabled={locked}
            aria-label="Transpor um semitom abaixo"
          >
            −
          </button>
          <button
            type="button"
            className={styles.control}
            onClick={() => transpose(1)}
            disabled={locked}
            aria-label="Transpor um semitom acima"
          >
            +
          </button>
          <div className={styles.capoGroup}>
            <button
              type="button"
              className={`${styles.control} ${capoOpen ? styles.controlActive : ''}`}
              onClick={() => setCapoOpen((value) => !value)}
              disabled={locked}
              aria-expanded={capoOpen}
              aria-controls="capo-stepper"
              aria-label={`Capo ${capo}. ${
                capoOpen ? 'Fechar ajuste do capo' : 'Abrir ajuste do capo'
              }.`}
            >
              <span className={styles.controlStack}>
                <span className={styles.controlLabel}>CAPO</span>
                <span className={styles.controlValue}>{capo}</span>
              </span>
            </button>
            {capoOpen ? (
              <div
                id="capo-stepper"
                className={styles.capoStepper}
                role="group"
                aria-label="Ajustar capo"
              >
                <button
                  type="button"
                  className={styles.capoStep}
                  onClick={() => setCapo(capo - 1)}
                  disabled={locked || capo <= 0}
                  aria-label="Diminuir capo"
                >
                  −
                </button>
                <span className={styles.capoValue} aria-live="polite">
                  {capo}
                </span>
                <button
                  type="button"
                  className={styles.capoStep}
                  onClick={() => setCapo(capo + 1)}
                  disabled={locked || capo >= 12}
                  aria-label="Aumentar capo"
                >
                  +
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={`${styles.control} ${locked ? styles.controlActive : ''}`}
            onClick={toggleLock}
            aria-pressed={locked}
            aria-label={locked ? 'Destravar controles' : 'Travar controles'}
          >
            {locked ? '🔒' : '🔓'}
          </button>
          <button
            type="button"
            className={`${styles.control} ${drawerOpen ? styles.controlActive : ''}`}
            onClick={() => setDrawerOpen((value) => !value)}
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? 'Fechar mais opções' : 'Abrir mais opções'}
          >
            ⋯
          </button>
        </nav>
      </div>
    </div>
  );
}
