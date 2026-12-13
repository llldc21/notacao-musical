import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router-dom';
import { renderToken } from '../../domain/music/render';
import type { Section } from '../../domain/model/types';
import { Button } from '../../ui/components/Button';
import { CapoStepper } from '../../ui/components/CapoStepper';
import { ChordChip } from '../../ui/components/ChordChip';
import { EmptyState } from '../../ui/components/EmptyState';
import { KeyPicker } from '../../ui/components/KeyPicker';
import { SectionCard } from '../../ui/components/SectionCard';
import { TokenInput } from '../../ui/components/TokenInput';
import { keyToName, nameToKey } from '../../ui/lib/keys';
import { setHistoryInterceptor } from './historyLeaveGuard';
import { useEditor } from './useEditor';
import styles from './EditorPage.module.css';

export function EditorPage() {
  const { songId } = useParams();
  const {
    song,
    loading,
    saving,
    dirty,
    hasPendingDrafts,
    saveState,
    conflicts,
    error,
    addSection,
    removeSection,
    addLine,
    removeLine,
    removeToken,
    setKey,
    setCapo,
    update,
    drafts,
    setLineText,
    commitLine,
    save,
    flush,
    clearConflicts,
    recovery,
    acceptRecovery,
    discardRecovery,
  } = useEditor(songId ?? null);

  const pending = dirty || hasPendingDrafts;
  // O useBlocker não bloqueia POP com segurança quando a entrada do histórico
  // foi criada fora do router (deep link/PWA: delta nulo ou zero). O voltar e o
  // avançar do navegador ficam com o guarda de popstate abaixo.
  const blocker = useBlocker(
    ({ historyAction }) => pending && historyAction !== 'POP',
  );
  const [historyPrompt, setHistoryPrompt] = useState(false);
  const bypassHistoryRef = useRef(false);
  const leaveOpen = blocker.state === 'blocked' || historyPrompt;
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(
    null,
  );
  const [renameDraft, setRenameDraft] = useState('');
  const renamingSectionIdRef = useRef<string | null>(null);
  const renameTriggerRefs = useRef(new Map<string, HTMLButtonElement>());

  const handleSave = async () => {
    try {
      await save();
    } catch {
      // O erro de gravação já aparece no banner do Editor.
    }
  };

  const saveLabel =
    saveState === 'saving' ? 'Salvando…' : pending ? 'Salvar' : 'Salvo';
  const statusText =
    saveState === 'error'
      ? 'Erro ao salvar'
      : saveState === 'saving'
        ? 'Salvando…'
        : pending
          ? 'Alterações não salvas'
          : 'Salvo';

  const leaveNow = () => {
    setHistoryPrompt(false);
    if (blocker.state === 'blocked') {
      blocker.proceed();
      return;
    }
    // O guarda de popstate devolve a URL do editor ao histórico; sai dela
    // ignorando o aviso uma única vez.
    bypassHistoryRef.current = true;
    window.history.back();
  };

  const saveAndLeave = async () => {
    try {
      await save();
    } catch {
      // O erro de gravação já aparece no banner do Editor.
      return;
    }
    leaveNow();
  };

  const leaveWithoutSaving = () => {
    leaveNow();
  };

  const stay = () => {
    setHistoryPrompt(false);
    if (blocker.state === 'blocked') blocker.reset();
  };

  // Voltar/avançar do histórico (inclusive no PWA standalone) com alterações
  // pendentes: desfaz a navegação POP, devolve a URL do editor e mostra o
  // mesmo diálogo de saída.
  useEffect(() => {
    if (!pending) return;
    const editorUrl = window.location.href;
    let restoring = false;
    setHistoryInterceptor(() => {
      if (restoring) return false;
      if (bypassHistoryRef.current) {
        bypassHistoryRef.current = false;
        return false;
      }
      if (window.location.href === editorUrl) {
        // Já voltou para uma entrada do próprio editor: não empilha outra.
        setHistoryPrompt(true);
        return true;
      }
      restoring = true;
      window.history.pushState(window.history.state, '', editorUrl);
      // O hash history do router só escuta popstate: avisa para ele reler a URL.
      window.dispatchEvent(
        new PopStateEvent('popstate', { state: window.history.state }),
      );
      restoring = false;
      setHistoryPrompt(true);
      return true;
    });
    return () => setHistoryInterceptor(null);
  }, [pending]);

  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  // PWA standalone e troca de aba: tenta gravar ao esconder a página. O
  // diário local mantém o texto se a transação não der tempo.
  useEffect(() => {
    const flushNow = () => {
      void flush().catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flush]);

  // A9 ainda não expõe setters por seção: usa o update genérico do hook.
  const patchSection = (sectionId: string, patch: Partial<Section>) => {
    if (!song) return;
    update({
      sections: song.sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    });
  };

  const confirmThen = (message: string, action: () => void) => {
    if (window.confirm(message)) action();
  };

  // Renomear seção: o nome é livre (RN07) e nomes repetidos são permitidos.
  const startRename = (section: Section) => {
    renamingSectionIdRef.current = section.id;
    setRenamingSectionId(section.id);
    setRenameDraft(section.name);
  };

  const closeRename = () => {
    renamingSectionIdRef.current = null;
    setRenamingSectionId(null);
  };

  const focusRenameTrigger = (sectionId: string) => {
    renameTriggerRefs.current.get(sectionId)?.focus();
  };

  const commitRename = (section: Section, returnFocus = false) => {
    if (renamingSectionIdRef.current !== section.id) return;
    const name = renameDraft.trim();
    // Nome vazio ou só espaços mantém o nome antigo.
    if (name) patchSection(section.id, { name });
    closeRename();
    if (returnFocus) focusRenameTrigger(section.id);
  };

  const cancelRename = (sectionId: string) => {
    closeRename();
    focusRenameTrigger(sectionId);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <Link to="/" className={styles.back}>
            ‹ Biblioteca
          </Link>
          {song ? (
            <div className={styles.headerActions}>
              <Link
                to={`/performance/${song.id}`}
                className={styles.headerLink}
              >
                Modo palco
              </Link>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {saveLabel}
              </Button>
            </div>
          ) : null}
        </div>
        <h1 className={styles.title}>{song?.title ?? 'Editor'}</h1>
        <p className={styles.subtitle}>
          {song?.artist || 'Sem artista'}
          {song ? ` · ${statusText}` : ''}
        </p>
      </header>

      {leaveOpen ? (
        <div
          className={styles.leaveDialog}
          role="alertdialog"
          aria-labelledby="leave-title"
          aria-describedby="leave-desc"
        >
          <p id="leave-title" className={styles.leaveTitle}>
            Sair com alterações não salvas?
          </p>
          <p id="leave-desc" className={styles.leaveText}>
            O texto digitado fica no diário local, mas a música pode não ter
            sido gravada.
          </p>
          <div className={styles.leaveActions}>
            <Button onClick={() => void saveAndLeave()}>Salvar e sair</Button>
            <Button variant="secondary" onClick={stay}>
              Ficar
            </Button>
            <Button variant="danger" onClick={leaveWithoutSaving}>
              Sair sem salvar
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className={styles.banner} role="alert">
          Erro ao carregar ou salvar: {error.message}
        </div>
      ) : null}

      {conflicts.length > 0 ? (
        <div className={styles.banner} role="status">
          <p>
            Conflito ao salvar: outra gravação tinha acordes diferentes. Nada
            foi apagado em silêncio.
          </p>
          <ul>
            {conflicts.map((conflict, index) => (
              <li key={`${conflict.sectionId}-${conflict.lineId}-${index}`}>
                {conflict.reason === 'stale-empty-line'
                  ? 'Uma cópia antiga e vazia tentou apagar uma linha com acordes. Mantive os acordes.'
                  : conflict.reason === 'divergent-tokens'
                    ? `A linha tinha outra versão (${conflict.incomingTokenCount} acordes recebidos x ${conflict.storedTokenCount} gravados). Mantive a versão gravada.`
                    : 'Uma seção que não veio na gravação foi preservada.'}
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="sm" onClick={clearConflicts}>
            Entendi
          </Button>
        </div>
      ) : null}

      {Object.keys(recovery).length > 0 ? (
        <div className={styles.banner} role="status">
          <p>
            Rascunhos encontrados no diário local. Confirme o que recuperar:
            nada é gravado sem a sua confirmação.
          </p>
          {Object.entries(recovery).map(([lineId, entry]) => (
            <div key={lineId} className={styles.line}>
              <code>{entry.text}</code>
              <div className={styles.sectionActions}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => acceptRecovery(lineId)}
                >
                  Recuperar
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => discardRecovery(lineId)}
                >
                  Descartar
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p className={styles.status} aria-live="polite">
          Carregando música…
        </p>
      ) : null}

      {!loading && !song ? (
        <EmptyState
          icon="♪"
          title="Música não encontrada"
          description="Ela pode ter sido removida ou o link está incorreto."
          action={
            <Link to="/">
              <Button>Voltar à biblioteca</Button>
            </Link>
          }
        />
      ) : null}

      {song ? (
        <>
          <div className={styles.toolbar}>
            <KeyPicker
              value={keyToName(song.key)}
              onChange={(name) => setKey(nameToKey(name))}
            />
            <CapoStepper value={song.capo} onChange={setCapo} />
            <div
              className={styles.modeToggle}
              role="group"
              aria-label="Como ler o acorde digitado"
            >
              <span className={styles.modeLabel}>Acorde digitado é</span>
              <Button
                variant={song.chordInputMode === 'somReal' ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={song.chordInputMode === 'somReal'}
                onClick={() => update({ chordInputMode: 'somReal' })}
              >
                Som real
              </Button>
              <Button
                variant={song.chordInputMode === 'forma' ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={song.chordInputMode === 'forma'}
                onClick={() => update({ chordInputMode: 'forma' })}
              >
                Forma com capo
              </Button>
            </div>
            <span className={styles.toolbarNote} role="status" aria-live="polite">
              <span className={styles.dot} aria-hidden="true" />
              {statusText}
            </span>
          </div>

          {song.sections.length === 0 ? (
            <EmptyState
              icon="§"
              title="Nenhuma seção"
              description="Adicione uma seção para começar a escrever a música."
              action={<Button onClick={() => addSection()}>+ Adicionar seção</Button>}
            />
          ) : (
            song.sections.map((section) => {
              const sectionKey = section.keyOverride ?? song.key;

              return (
                <SectionCard
                  key={section.id}
                  className={styles.sectionCard}
                  title={section.name}
                  repeat={section.repeat}
                  keyLabel={
                    section.keyOverride ? keyToName(section.keyOverride) : null
                  }
                  actions={
                    <div className={styles.sectionActions}>
                      <Button
                        variant="ghost"
                        size="sm"
                        ref={(node) => {
                          if (node) renameTriggerRefs.current.set(section.id, node);
                          else renameTriggerRefs.current.delete(section.id);
                        }}
                        onClick={() => startRename(section)}
                        aria-label={`Renomear seção ${section.name}`}
                        aria-expanded={renamingSectionId === section.id}
                      >
                        Renomear
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => addLine(section.id)}
                      >
                        + Linha
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          confirmThen(
                            `Remover a seção “${section.name}”? A remoção não pode ser desfeita.`,
                            () => removeSection(section.id),
                          )
                        }
                        aria-label={`Remover seção ${section.name}`}
                      >
                        Remover
                      </Button>
                    </div>
                  }
                >
                  {renamingSectionId === section.id ? (
                    <div className={styles.renameRow}>
                      <input
                        className={styles.renameInput}
                        aria-label={`Novo nome da seção ${section.name}`}
                        value={renameDraft}
                        ref={(node) => {
                          if (!node) return;
                          // Sem autoFocus: foca sem rolar e depois alinha o
                          // cartão da seção abaixo do cabeçalho fixo.
                          node.focus({ preventScroll: true });
                          node
                            .closest('section')
                            ?.scrollIntoView?.({ block: 'start' });
                        }}
                        onChange={(event) => setRenameDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            commitRename(section, true);
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            cancelRename(section.id);
                          }
                        }}
                        onBlur={() => commitRename(section)}
                      />
                      <p className={styles.renameHint}>
                        Enter salva, Esc cancela. Nome vazio mantém o atual.
                      </p>
                    </div>
                  ) : null}
                  <div className={styles.sectionControls}>
                    <KeyPicker
                      label="Tom da seção"
                      value={
                        section.keyOverride
                          ? keyToName(section.keyOverride)
                          : keyToName(song.key)
                      }
                      onChange={(name) =>
                        patchSection(section.id, { keyOverride: nameToKey(name) })
                      }
                    />
                    {section.keyOverride ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patchSection(section.id, { keyOverride: null })
                        }
                      >
                        Usar tom da música
                      </Button>
                    ) : null}
                    <Button
                      variant={section.repeat === 2 ? 'primary' : 'secondary'}
                      size="sm"
                      aria-pressed={section.repeat === 2}
                      onClick={() =>
                        patchSection(section.id, {
                          repeat: section.repeat === 2 ? null : 2,
                        })
                      }
                    >
                      {section.repeat === 2 ? 'Repetição 2x ativa' : 'Repetir 2x'}
                    </Button>
                  </div>

                  {section.lines.length === 0 ? (
                    <p className={styles.emptyLine}>
                      Nenhuma linha. Use “+ Linha” para adicionar.
                    </p>
                  ) : (
                    section.lines.map((line, lineIndex) => (
                      <div key={line.id} className={styles.line}>
                        <div className={styles.lineHeader}>
                          <span className={styles.lineLabel}>Linha</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              confirmThen(
                                'Remover esta linha? A remoção não pode ser desfeita.',
                                () => removeLine(section.id, line.id),
                              )
                            }
                            aria-label="Remover linha"
                          >
                            ×
                          </Button>
                        </div>

                        {line.tokens.length > 0 ? (
                          <div className={styles.chips}>
                            {line.tokens.map((token) => {
                              const rendered = renderToken(token, {
                                key: sectionKey,
                                primaryDisplay: song.primaryDisplay,
                              });

                              return (
                                <span key={token.id} className={styles.tokenWrap}>
                                  <ChordChip
                                    primary={rendered.primary}
                                    secondary={rendered.secondary}
                                    valid={token.valid}
                                    warning={rendered.warning}
                                    size="sm"
                                  />
                                  <button
                                    type="button"
                                    className={styles.tokenRemove}
                                    onClick={() =>
                                      confirmThen(
                                        `Remover o acorde “${token.raw}”? A remoção não pode ser desfeita.`,
                                        () =>
                                          removeToken(section.id, line.id, token.id),
                                      )
                                    }
                                    aria-label={`Remover token ${token.raw}`}
                                  >
                                    ×
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        ) : null}

                        <TokenInput
                          value={drafts[line.id]?.text ?? ''}
                          onChange={(value) => setLineText(line.id, value)}
                          onCommit={() => commitLine(line.id)}
                          keyContext={sectionKey}
                          ariaLabel={`Acordes da linha ${lineIndex + 1} da seção ${section.name}`}
                          placeholder="1, 4, 5/7 ou C, F, G/B"
                        />
                      </div>
                    ))
                  )}
                </SectionCard>
              );
            })
          )}

          {song.sections.length > 0 ? (
            <Button
              variant="secondary"
              fullWidth
              onClick={() => addSection()}
            >
              + Adicionar seção
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
