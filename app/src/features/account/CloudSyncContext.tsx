import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { notifyDataChanged } from '../../domain/cloud/events';
import {
  hasLocalLibraryData,
  hasLocalSettingsData,
} from '../../domain/cloud/localTables';
import { runSync } from '../../domain/cloud/runSync';
import { isSyncCancelled } from '../../domain/cloud/syncCore';
import { currentSyncEpoch, invalidateSync } from '../../domain/cloud/syncEpoch';
import {
  authRedirectUrl,
  getSupabaseClient,
  isCloudConfigured,
} from '../../domain/cloud/supabaseClient';
import type { ConflictCopy } from '../../domain/model/types';
import { applyAccountScope } from '../../domain/storage/accountScope';
import {
  clearConflictCopies,
  listConflictCopies,
} from '../../domain/storage/conflicts';
import { getDB } from '../../domain/storage/db';
import { clearTombstones } from '../../domain/storage/tombstones';

export type SyncPhase =
  | 'local-only'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'error';

export interface SyncState {
  phase: SyncPhase;
  lastSyncedAt: number | null;
  error: string | null;
  conflicts: number;
}

export interface CloudUser {
  id: string;
  email: string | null;
}

export type UploadChoice = 'pending' | 'accepted' | 'declined';

export interface CloudSyncValue {
  configured: boolean;
  authReady: boolean;
  user: CloudUser | null;
  online: boolean;
  sync: SyncState;
  uploadChoice: UploadChoice;
  conflicts: ConflictCopy[];
  signIn: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  acceptUpload: () => void;
  declineUpload: () => void;
  wipeLocalData: () => Promise<void>;
  refreshConflicts: () => Promise<void>;
  clearConflicts: () => Promise<void>;
}

const CloudSyncContext = createContext<CloudSyncValue | null>(null);

function messageOf(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

function toUser(session: Session | null): CloudUser | null {
  if (!session?.user) return null;
  return { id: session.user.id, email: session.user.email ?? null };
}

function uploadKey(userId: string): string {
  return `cifras.cloudUpload.${userId}`;
}

function readUploadChoice(userId: string): UploadChoice {
  const saved = localStorage.getItem(uploadKey(userId));
  return saved === 'accepted' || saved === 'declined' ? saved : 'pending';
}

/**
 * Estado de autenticação e sincronização. IndexedDB continua sendo a fonte
 * local: login e sync nunca apagam dados locais sem ação explícita.
 */
export function CloudSyncProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => getSupabaseClient(), []);
  const configured = isCloudConfigured();

  const [user, setUser] = useState<CloudUser | null>(null);
  const userRef = useRef<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [uploadChoice, setUploadChoice] = useState<UploadChoice>('pending');
  const [conflicts, setConflicts] = useState<ConflictCopy[]>([]);
  const [sync, setSync] = useState<SyncState>({
    phase: 'local-only',
    lastSyncedAt: null,
    error: null,
    conflicts: 0,
  });
  const syncBusyRef = useRef(false);
  const wipeInProgressRef = useRef(false);
  // Depois de apagar o aparelho, nada sincroniza até uma ativação explícita.
  const syncBlockedRef = useRef(false);
  // Enquanto a troca de banco local (por conta) não termina, nada lê nem grava.
  const [scopeReady, setScopeReady] = useState(false);
  const scopeReadyRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(toUser(data.session));
      setAuthReady(true);
    });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser(toUser(session));
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    if (!user) {
      setUploadChoice('pending');
      return;
    }
    setUploadChoice(readUploadChoice(user.id));
  }, [user]);

  const refreshConflicts = useCallback(async () => {
    const rows = await listConflictCopies();
    setConflicts(rows);
    setSync((current) => ({ ...current, conflicts: rows.length }));
  }, []);

  // Cada conta tem o seu banco local. A troca é feita antes de ler qualquer
  // dado da sessão; o conteúdo anônimo migra para a conta que entrou.
  useEffect(() => {
    let alive = true;
    // Troca de conta invalida um ciclo em voo: ele não pode gravar no banco novo.
    invalidateSync();
    scopeReadyRef.current = false;
    setScopeReady(false);
    void (async () => {
      try {
        await applyAccountScope(user?.id ?? null);
      } finally {
        if (!alive) return;
        scopeReadyRef.current = true;
        setScopeReady(true);
        notifyDataChanged();
        await refreshConflicts();
        setSync((current) =>
          user
            ? current
            : { phase: 'local-only', lastSyncedAt: null, error: null, conflicts: 0 },
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id, refreshConflicts]);

  const syncNow = useCallback(async () => {
    const currentUser = userRef.current;
    if (!client || !currentUser || syncBusyRef.current) return;
    if (!scopeReadyRef.current) return;
    if (wipeInProgressRef.current || syncBlockedRef.current) return;
    if (!navigator.onLine) {
      setSync((current) => ({ ...current, phase: 'offline' }));
      return;
    }
    // A época fica presa ao ciclo: uma limpeza ou troca de conta o descarta.
    const epoch = currentSyncEpoch();
    syncBusyRef.current = true;
    setSync((current) => ({ ...current, phase: 'syncing', error: null }));
    try {
      const summary = await runSync(client, currentUser.id, {
        isStale: () => currentSyncEpoch() !== epoch,
      });
      // Terminou, mas uma limpeza/troca de conta aconteceu no meio: descarta.
      if (currentSyncEpoch() !== epoch) return;
      const rows = await listConflictCopies();
      setConflicts(rows);
      setSync({
        phase: 'synced',
        lastSyncedAt: summary.at,
        error: null,
        conflicts: rows.length,
      });
    } catch (value) {
      // Ciclo descartado por limpeza/troca de conta: o estado novo já manda.
      if (isSyncCancelled(value)) return;
      setSync((current) => ({
        ...current,
        phase: 'error',
        error: messageOf(value),
      }));
    } finally {
      syncBusyRef.current = false;
    }
  }, [client]);

  // Primeiro login: só pergunta se há algo local para enviar.
  useEffect(() => {
    if (!user || !scopeReady || uploadChoice !== 'pending') return;
    let alive = true;
    void (async () => {
      const hasData =
        (await hasLocalLibraryData()) || (await hasLocalSettingsData());
      if (!alive || hasData) return;
      localStorage.setItem(uploadKey(user.id), 'accepted');
      setUploadChoice('accepted');
    })();
    return () => {
      alive = false;
    };
  }, [user, scopeReady, uploadChoice]);

  // Sincroniza ao entrar, ao voltar a rede e ao ativar a nuvem.
  useEffect(() => {
    if (!user || !authReady || !scopeReady || uploadChoice !== 'accepted') {
      return;
    }
    if (!online) {
      setSync((current) =>
        current.phase === 'syncing' ? current : { ...current, phase: 'offline' },
      );
      return;
    }
    void syncNow();
  }, [user, authReady, scopeReady, uploadChoice, online, syncNow]);

  const acceptUpload = useCallback(() => {
    const currentUser = userRef.current;
    if (currentUser) localStorage.setItem(uploadKey(currentUser.id), 'accepted');
    // Ação explícita: libera a sincronização bloqueada pela limpeza.
    syncBlockedRef.current = false;
    setUploadChoice('accepted');
  }, []);

  const declineUpload = useCallback(() => {
    const currentUser = userRef.current;
    if (currentUser) localStorage.setItem(uploadKey(currentUser.id), 'declined');
    setUploadChoice('declined');
  }, []);

  const signIn = useCallback(
    async (email: string) => {
      if (!client) return { error: 'Nuvem não configurada neste app.' };
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: true,
          emailRedirectTo: authRedirectUrl(),
        },
      });
      return { error: error ? error.message : null };
    },
    [client],
  );

  const signOut = useCallback(async () => {
    // Só encerra a sessão. Os dados locais ficam.
    await client?.auth.signOut();
  }, [client]);

  const wipeLocalData = useCallback(async () => {
    const currentUser = userRef.current;
    wipeInProgressRef.current = true;
    syncBlockedRef.current = true;
    // Invalida o ciclo em voo antes de limpar: a resposta atrasada é descartada
    // pelo guard e não grava no banco da conta nem no anônimo.
    invalidateSync();
    try {
      const db = await getDB();
      // Limpa também os metadados de sync (lápides, conflitos, carimbo dos
      // ajustes), senão o próximo sync baixa a nuvem de volta.
      await Promise.all([
        db.clear('songs'),
        db.clear('setlists'),
        db.clear('settings'),
        db.clear('meta'),
      ]);
      await Promise.all([clearTombstones(), clearConflictCopies()]);
      setConflicts([]);
      setSync({
        phase: 'local-only',
        lastSyncedAt: null,
        error: null,
        conflicts: 0,
      });
      notifyDataChanged();

      // Sincronização desligada até uma ação explícita de ativar/baixar.
      if (currentUser) {
        localStorage.setItem(uploadKey(currentUser.id), 'declined');
      }
      // Sai da conta: sem sessão, nada sincroniza por conta própria de novo.
      await client?.auth.signOut();
    } finally {
      wipeInProgressRef.current = false;
    }
  }, [client]);

  const clearConflicts = useCallback(async () => {
    await clearConflictCopies();
    setConflicts([]);
    setSync((current) => ({ ...current, conflicts: 0 }));
  }, []);

  const value = useMemo<CloudSyncValue>(
    () => ({
      configured,
      authReady,
      user,
      online,
      sync,
      uploadChoice,
      conflicts,
      signIn,
      signOut,
      syncNow,
      acceptUpload,
      declineUpload,
      wipeLocalData,
      refreshConflicts,
      clearConflicts,
    }),
    [
      configured,
      authReady,
      user,
      online,
      sync,
      uploadChoice,
      conflicts,
      signIn,
      signOut,
      syncNow,
      acceptUpload,
      declineUpload,
      wipeLocalData,
      refreshConflicts,
      clearConflicts,
    ],
  );

  return (
    <CloudSyncContext.Provider value={value}>
      {children}
    </CloudSyncContext.Provider>
  );
}

export function useCloudSync(): CloudSyncValue {
  const value = useContext(CloudSyncContext);
  if (!value) {
    throw new Error('useCloudSync precisa do CloudSyncProvider.');
  }
  return value;
}
