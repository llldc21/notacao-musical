import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Song } from '../../domain/model/types';
import { shapeKey } from '../../domain/music/capo';
import { Button } from '../../ui/components/Button';
import { CapoStepper } from '../../ui/components/CapoStepper';
import { EmptyState } from '../../ui/components/EmptyState';
import { KeyPicker } from '../../ui/components/KeyPicker';
import { keyToName, nameToKey } from '../../ui/lib/keys';
import { useLibrary } from './useLibrary';
import styles from './LibraryPage.module.css';

function messageOf(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

export function LibraryPage() {
  const {
    songs,
    totalCount,
    loading,
    error,
    query,
    setQuery,
    favoriteOnly,
    setFavoriteOnly,
    toggleFavoriteOnly,
    createSong,
    toggleFavorite,
    refresh,
  } = useLibrary();

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [key, setKey] = useState('C');
  const [capo, setCapo] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menuSongId, setMenuSongId] = useState<string | null>(null);

  const hasFilters = query.trim().length > 0 || favoriteOnly;

  const clearFilters = () => {
    setQuery('');
    setFavoriteOnly(false);
  };

  const resetForm = () => {
    setTitle('');
    setArtist('');
    setKey('C');
    setCapo(0);
    setFormOpen(false);
  };

  const handleCreate = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await createSong({
        title,
        artist,
        key: nameToKey(key),
        capo,
      });
      // Garante que a música nova apareça mesmo com filtro ativo.
      clearFilters();
      resetForm();
    } catch (value) {
      setActionError(messageOf(value));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFavorite = async (song: Song) => {
    setActionError(null);
    try {
      await toggleFavorite(song);
    } catch (value) {
      setActionError(messageOf(value));
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Repertório</h1>
          <p className={styles.subtitle}>
            {hasFilters
              ? `${songs.length} de ${totalCount} músicas`
              : `${totalCount} músicas`}{' '}
            · biblioteca local
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>Nova música</Button>
      </header>

      {formOpen ? (
        <form
          className={styles.createForm}
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreate();
          }}
        >
          <h2 className={styles.formTitle}>Nova música</h2>

          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Título</span>
              <input
                className={styles.formInput}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Nome da música"
                autoFocus
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Artista</span>
              <input
                className={styles.formInput}
                value={artist}
                onChange={(event) => setArtist(event.target.value)}
                placeholder="Opcional"
              />
            </label>
          </div>

          <div className={styles.formControls}>
            <KeyPicker value={key} onChange={setKey} label="Tom" />
            <CapoStepper value={capo} onChange={setCapo} label="Capo" />
            <div className={styles.formActions}>
              <Button variant="secondary" onClick={resetForm} disabled={busy}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!title.trim() || busy}>
                {busy ? 'Criando…' : 'Criar'}
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {error ? (
        <div className={styles.banner} role="alert">
          <span>Erro ao carregar músicas: {error.message}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refresh()}
          >
            Tentar de novo
          </Button>
        </div>
      ) : null}

      {actionError ? (
        <div className={styles.banner} role="alert">
          <span>{actionError}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setActionError(null)}
          >
            Fechar
          </Button>
        </div>
      ) : null}

      <div className={styles.filters}>
        <div className={styles.searchWrap}>
          <span className={styles.searchIcon} aria-hidden="true">
            ⌕
          </span>
          <input
            className={styles.search}
            type="search"
            inputMode="search"
            placeholder="Buscar por título, artista ou tag"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Buscar músicas"
          />
        </div>
        <Button
          variant={favoriteOnly ? 'primary' : 'secondary'}
          onClick={toggleFavoriteOnly}
          aria-pressed={favoriteOnly}
        >
          {favoriteOnly ? '★ Favoritas' : '☆ Favoritas'}
        </Button>
      </div>

      {loading && songs.length === 0 ? (
        <p className={styles.status} aria-live="polite">
          Carregando músicas…
        </p>
      ) : null}

      {!loading && songs.length === 0 ? (
        <EmptyState
          icon="♪"
          title={hasFilters ? 'Nenhuma música encontrada' : 'Nenhuma música'}
          description={
            hasFilters
              ? 'Tente outro termo ou limpe os filtros.'
              : 'Crie a primeira música do seu repertório.'
          }
          action={
            hasFilters ? (
              <Button onClick={clearFilters}>Limpar filtros</Button>
            ) : (
              <Button onClick={() => setFormOpen(true)}>Nova música</Button>
            )
          }
        />
      ) : null}

      {songs.length > 0 ? (
        <ul className={styles.list}>
          {songs.map((song) => (
            <li key={song.id} className={styles.item}>
              <div className={styles.itemRow}>
                <div className={styles.itemMain}>
                  <div className={styles.itemTitleRow}>
                    <span className={styles.itemTitle}>{song.title}</span>
                  </div>
                  <span className={styles.itemArtist}>
                    {song.artist || 'Sem artista'}
                  </span>
                  <div className={styles.metaRow}>
                    <span className={styles.meta}>
                      Tom {keyToName(song.key)}
                    </span>
                    <span className={styles.meta}>
                      {song.capo ? `Capo ${song.capo}ª` : 'Sem capo'}
                    </span>
                    {song.capo > 0 ? (
                      <span className={styles.meta}>
                        Forma {keyToName(shapeKey(song.key, song.capo))}
                      </span>
                    ) : null}
                    {song.tags.map((tag) => (
                      <span key={tag} className={styles.tag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className={styles.itemActions}>
                  <Link
                    to={`/performance/${song.id}`}
                    className={styles.openLink}
                    aria-label={`Abrir ${song.title}`}
                  >
                    Abrir
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    className={styles.menuButton}
                    onClick={() =>
                      setMenuSongId((current) =>
                        current === song.id ? null : song.id,
                      )
                    }
                    aria-expanded={menuSongId === song.id}
                    aria-controls={`actions-${song.id}`}
                    aria-label={
                      menuSongId === song.id
                        ? `Fechar ações de ${song.title}`
                        : `Mais ações de ${song.title}`
                    }
                  >
                    ⋯
                  </Button>
                </div>
              </div>

              {menuSongId === song.id ? (
                <div className={styles.itemMenu} id={`actions-${song.id}`}>
                  <Link
                    to={`/editor/${song.id}`}
                    className={styles.menuAction}
                    aria-label={`Editar ${song.title}`}
                  >
                    Editar
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    className={song.favorite ? styles.favoriteActive : undefined}
                    onClick={() => void handleToggleFavorite(song)}
                    aria-pressed={song.favorite}
                    aria-label={
                      song.favorite
                        ? `Remover ${song.title} dos favoritos`
                        : `Marcar ${song.title} como favorita`
                    }
                  >
                    {song.favorite ? '★ Favorita' : '☆ Favoritar'}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
