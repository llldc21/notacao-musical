import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createId } from '../../domain/model/ids';
import type { Setlist } from '../../domain/model/types';
import { useSetlists } from '../../hooks/useSetlists';
import { useSongs } from '../../hooks/useSongs';
import { Button } from '../../ui/components/Button';
import { CapoStepper } from '../../ui/components/CapoStepper';
import { EmptyState } from '../../ui/components/EmptyState';
import { KeyPicker } from '../../ui/components/KeyPicker';
import { SectionCard } from '../../ui/components/SectionCard';
import { keyToName, nameToKey } from '../../ui/lib/keys';
import { useSetlist } from './useSetlist';
import styles from './SetlistPage.module.css';

function messageOf(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

export function SetlistPage() {
  const {
    setlists,
    loading: listLoading,
    error: listError,
    refresh,
    save,
    renameSetlist,
    deleteSetlist,
  } = useSetlists();

  const {
    songs,
    loading: songsLoading,
    error: songsError,
  } = useSongs();

  const [activeId, setActiveId] = useState<string | null>(null);
  const {
    setlist,
    loading: detailLoading,
    saving,
    error: detailError,
    addSong,
    removeItem,
    setItemKey,
    setItemCapo,
    moveItem,
  } = useSetlist(activeId);

  const [newName, setNewName] = useState('');
  const [addSongId, setAddSongId] = useState('');
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingRemoveItemId, setPendingRemoveItemId] = useState<string | null>(
    null,
  );
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const selectedSongId = addSongId || songs[0]?.id || '';
  const findSong = (songId: string) => songs.find((song) => song.id === songId);

  const run = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (value) {
      setActionError(messageOf(value));
    }
  };

  const startRename = (target: Setlist) => {
    setRenamingId(target.id);
    setRenameValue(target.name);
    setPendingDeleteId(null);
  };

  const submitRename = async (id: string) => {
    const name = renameValue.trim();
    if (!name) return;
    await run(async () => {
      await renameSetlist(id, name);
      setRenamingId(null);
    });
  };

  const confirmDelete = async (id: string) => {
    await run(async () => {
      await deleteSetlist(id);
      if (activeId === id) setActiveId(null);
      setPendingDeleteId(null);
    });
  };

  const createSetlist = async () => {
    if (creating) return;
    setCreating(true);
    setActionError(null);

    const now = Date.now();
    const draft: Setlist = {
      id: createId('setlist'),
      name: newName.trim() || `Setlist ${setlists.length + 1}`,
      items: [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      const saved = await save(draft);
      setNewName('');
      setActiveId(saved.id);
    } catch (value) {
      setActionError(messageOf(value));
    } finally {
      setCreating(false);
    }
  };

  const closeSetlist = () => {
    setActiveId(null);
    setPendingRemoveItemId(null);
    setEditingItemId(null);
    void refresh();
  };

  /* ----------------------------- Detalhe ----------------------------- */
  if (activeId !== null) {
    const items = setlist
      ? [...setlist.items].sort((a, b) => a.order - b.order)
      : [];

    return (
      <div className={styles.page}>
        <header className={styles.detailHeader}>
          <Button
            variant="ghost"
            size="sm"
            onClick={closeSetlist}
            className={styles.back}
          >
            ‹ Setlists
          </Button>
          <div className={styles.detailTitleRow}>
            <h1 className={styles.detailTitle}>
              {setlist?.name ?? 'Setlist'}
            </h1>
            <span className={styles.count}>
              {items.length} {items.length === 1 ? 'música' : 'músicas'}
            </span>
            {saving ? <span className={styles.saving}>Salvando…</span> : null}
          </div>
          <p className={styles.note}>
            Tom e capo alterados aqui valem só para esta execução. A música na
            biblioteca não muda.
          </p>
        </header>

        {detailError ? (
          <div className={styles.banner} role="alert">
            <span>Erro no setlist: {detailError.message}</span>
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

        {detailLoading ? (
          <p className={styles.status} aria-live="polite">
            Carregando setlist…
          </p>
        ) : null}

        {!detailLoading && !setlist ? (
          <EmptyState
            icon="≡"
            title="Setlist não encontrado"
            description="Ele pode ter sido removido."
            action={<Button onClick={closeSetlist}>Voltar para Setlists</Button>}
          />
        ) : null}

        {setlist ? (
          <>
            {songsError ? (
              <div className={styles.banner} role="alert">
                <span>Erro ao carregar músicas: {songsError.message}</span>
              </div>
            ) : null}

            <div className={styles.addRow}>
              <label className="sr-only" htmlFor="add-song">
                Música para adicionar
              </label>
              <select
                id="add-song"
                className={styles.select}
                value={selectedSongId}
                onChange={(event) => setAddSongId(event.target.value)}
                disabled={songsLoading || songs.length === 0}
              >
                {songs.length === 0 ? (
                  <option value="">Nenhuma música na biblioteca</option>
                ) : (
                  songs.map((song) => (
                    <option key={song.id} value={song.id}>
                      {song.title}
                      {song.artist ? ` · ${song.artist}` : ''}
                    </option>
                  ))
                )}
              </select>
              <Button
                onClick={() => void run(() => addSong(selectedSongId))}
                disabled={!selectedSongId}
              >
                Adicionar
              </Button>
            </div>

            {items.length === 0 ? (
              <EmptyState
                icon="♪"
                title="Setlist vazio"
                description="Adicione músicas com o seletor acima para montar a ordem do show."
              />
            ) : (
              <ol className={styles.entries}>
                {items.map((item, index) => {
                  const song = findSong(item.songId);
                  const songTitle = song?.title ?? item.songId;
                  const baseKey = song ? keyToName(song.key) : 'C';
                  const baseCapo = song?.capo ?? 0;
                  const effectiveKey = item.keyOverride
                    ? keyToName(item.keyOverride)
                    : baseKey;
                  const effectiveCapo = item.capoOverride ?? baseCapo;
                  const hasOverride =
                    item.keyOverride !== null || item.capoOverride !== null;

                  return (
                    <li key={item.id} className={styles.entry}>
                      <div className={styles.entryTop}>
                        <span className={styles.order}>{index + 1}</span>
                        <div className={styles.entryMain}>
                          <span className={styles.entryTitle}>{songTitle}</span>
                          <span className={styles.entryArtist}>
                            {song?.artist || 'Sem artista'} · Tom {effectiveKey}
                            {effectiveCapo ? ` · Capo ${effectiveCapo}ª` : ''}
                          </span>
                          {hasOverride ? (
                            <span className={styles.overrideTag}>
                              Ajuste ativo:
                              {item.keyOverride !== null ? ' Tom' : ''}
                              {item.capoOverride !== null ? ' Capo' : ''}
                            </span>
                          ) : null}
                        </div>
                        <div className={styles.entryActions}>
                          <Link
                            to={`/performance/${item.songId}?setlistItem=${item.id}`}
                            className={styles.playLink}
                          >
                            Tocar
                          </Link>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void run(() => moveItem(item.id, -1))}
                            disabled={index === 0}
                            aria-label={`Subir ${songTitle}`}
                          >
                            ↑
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void run(() => moveItem(item.id, 1))}
                            disabled={index === items.length - 1}
                            aria-label={`Descer ${songTitle}`}
                          >
                            ↓
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPendingRemoveItemId(item.id)}
                            aria-label={`Remover ${songTitle}`}
                            aria-expanded={pendingRemoveItemId === item.id}
                            aria-controls={
                              pendingRemoveItemId === item.id
                                ? `remove-${item.id}`
                                : undefined
                            }
                          >
                            ×
                          </Button>
                        </div>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        className={styles.editToggle}
                        onClick={() =>
                          setEditingItemId((current) =>
                            current === item.id ? null : item.id,
                          )
                        }
                        aria-expanded={editingItemId === item.id}
                        aria-controls={`override-${item.id}`}
                      >
                        {editingItemId === item.id
                          ? 'Fechar tom e capo'
                          : 'Ajustar tom e capo'}
                      </Button>

                      {editingItemId === item.id ? (
                        <div
                          className={styles.overrideFields}
                          id={`override-${item.id}`}
                        >
                          <KeyPicker
                            label="Tom"
                            value={effectiveKey}
                            onChange={(name) =>
                              void run(() =>
                                setItemKey(item.id, nameToKey(name)),
                              )
                            }
                          />
                          <CapoStepper
                            label="Capo"
                            value={effectiveCapo}
                            onChange={(value) =>
                              void run(() => setItemCapo(item.id, value))
                            }
                          />
                          {hasOverride ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                void run(async () => {
                                  await setItemKey(item.id, null);
                                  await setItemCapo(item.id, null);
                                  setEditingItemId(null);
                                })
                              }
                            >
                              Usar original
                            </Button>
                          ) : null}
                        </div>
                      ) : null}

                      {pendingRemoveItemId === item.id ? (
                        <div
                          className={styles.confirmRow}
                          id={`remove-${item.id}`}
                          role="alert"
                        >
                          <span className={styles.confirmText}>
                            Remover “{songTitle}” do setlist? Não dá para
                            desfazer.
                          </span>
                          <div className={styles.confirmActions}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setPendingRemoveItemId(null)}
                            >
                              Cancelar
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() =>
                                void run(async () => {
                                  await removeItem(item.id);
                                  setPendingRemoveItemId(null);
                                })
                              }
                            >
                              Remover
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        ) : null}
      </div>
    );
  }

  /* ----------------------------- Lista ----------------------------- */
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Setlists</h1>
          <p className={styles.subtitle}>
            Monte a ordem do show. Cada item guarda seu tom e capo.
          </p>
        </div>
      </header>

      <form
        className={styles.createRow}
        onSubmit={(event) => {
          event.preventDefault();
          void createSetlist();
        }}
      >
        <label className="sr-only" htmlFor="new-setlist">
          Nome do novo setlist
        </label>
        <input
          id="new-setlist"
          className={styles.input}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="Nome do setlist"
        />
        <Button type="submit" disabled={creating}>
          {creating ? 'Criando…' : '+ Setlist'}
        </Button>
      </form>

      {listError ? (
        <div className={styles.banner} role="alert">
          <span>Erro ao carregar setlists: {listError.message}</span>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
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

      {listLoading && setlists.length === 0 ? (
        <p className={styles.status} aria-live="polite">
          Carregando setlists…
        </p>
      ) : null}

      {!listLoading && setlists.length === 0 ? (
        <EmptyState
          icon="≡"
          title="Nenhum setlist"
          description="Crie um setlist para organizar as músicas do próximo show."
          action={
            <Button onClick={() => void createSetlist()}>Criar setlist</Button>
          }
        />
      ) : null}

      {setlists.map((setlist) => (
        <SectionCard
          key={setlist.id}
          title={setlist.name}
          actions={
            <div className={styles.cardActions}>
              <span className={styles.count}>
                {setlist.items.length}{' '}
                {setlist.items.length === 1 ? 'música' : 'músicas'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => startRename(setlist)}
              >
                Renomear
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPendingDeleteId(setlist.id);
                  setRenamingId(null);
                }}
              >
                Excluir
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveId(setlist.id)}
              >
                Abrir
              </Button>
            </div>
          }
        >
          {renamingId === setlist.id ? (
            <form
              className={styles.renameRow}
              onSubmit={(event) => {
                event.preventDefault();
                void submitRename(setlist.id);
              }}
            >
              <input
                className={styles.input}
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                aria-label={`Novo nome para ${setlist.name}`}
                autoFocus
              />
              <Button type="submit" size="sm" disabled={!renameValue.trim()}>
                Salvar
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRenamingId(null)}
              >
                Cancelar
              </Button>
            </form>
          ) : null}

          {pendingDeleteId === setlist.id ? (
            <div className={styles.confirmRow} role="alert">
              <span className={styles.confirmText}>
                Excluir “{setlist.name}”? Não dá para desfazer.
              </span>
              <div className={styles.confirmActions}>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void confirmDelete(setlist.id)}
                >
                  Excluir
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPendingDeleteId(null)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}

          {setlist.items.length === 0 ? (
            <p className={styles.muted}>Nenhuma música ainda.</p>
          ) : (
            <ol className={styles.previewList}>
              {[...setlist.items]
                .sort((a, b) => a.order - b.order)
                .map((item, index) => {
                  const song = findSong(item.songId);
                  const effectiveKey = item.keyOverride
                    ? keyToName(item.keyOverride)
                    : song
                      ? keyToName(song.key)
                      : 'C';
                  const effectiveCapo = item.capoOverride ?? song?.capo ?? 0;

                  return (
                    <li key={item.id} className={styles.previewItem}>
                      <span className={styles.order}>{index + 1}</span>
                      <span className={styles.previewTitle}>
                        {song?.title ?? item.songId}
                      </span>
                      <span className={styles.previewMeta}>
                        {effectiveKey}
                        {effectiveCapo ? ` · ${effectiveCapo}ª` : ''}
                      </span>
                    </li>
                  );
                })}
            </ol>
          )}
        </SectionCard>
      ))}
    </div>
  );
}
