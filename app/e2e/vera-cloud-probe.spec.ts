import { expect, test, type Page } from '@playwright/test';

/**
 * Sondas independentes da Vera para login + sync.
 * Não fazem parte do aceite: registram o comportamento atual em casos de risco.
 */

const SUPABASE_HOST = 'pfddtbdrpwyrlrqxyufk.supabase.co';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const AUTH_STORAGE_KEY = `sb-${SUPABASE_HOST.split('.')[0]}-auth-token`;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': '*',
  'content-type': 'application/json',
};

function fakeJwt(userId: string, email: string): string {
  const part = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return [
    part({ alg: 'HS256', typ: 'JWT' }),
    part({ sub: userId, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }),
    'assinatura-falsa',
  ].join('.');
}

function sessionFor(userId: string, email: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: fakeJwt(userId, email),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: `fake-refresh-${userId}`,
    user: {
      id: userId,
      email,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

const C_MAJOR = { tonic: { letter: 'C', accidental: 0 }, prefer: 'sharp' } as const;

function makeSong(id: string, title: string, updatedAt = Date.now()) {
  return {
    id,
    schemaVersion: 1,
    title,
    artist: 'Banda QA',
    key: C_MAJOR,
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    favorite: false,
    favoriteFlag: 0,
    tags: [],
    createdAt: updatedAt,
    updatedAt,
    sections: [],
  };
}

async function seedSongs(page: Page, songs: Record<string, unknown>[]) {
  await page.goto('/');
  await page.getByText('Crie a primeira música do seu repertório.').waitFor();
  await page.evaluate(async (values) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('music-notation', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const value of values) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('songs', 'readwrite');
        tx.objectStore('songs').put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    db.close();
  }, songs);
}

async function setSession(
  page: Page,
  userId: string,
  email: string,
  choice: 'accepted' | 'declined' | null,
) {
  await page.evaluate(
    ({ key, value, choiceKey, choice }) => {
      localStorage.setItem(key, JSON.stringify(value));
      if (choice) localStorage.setItem(choiceKey, choice);
    },
    {
      key: AUTH_STORAGE_KEY,
      value: sessionFor(userId, email),
      choiceKey: `cifras.cloudUpload.${userId}`,
      choice,
    },
  );
  await page.reload();
}

async function readStore(
  page: Page,
  store: string,
  dbName = 'music-notation',
): Promise<Record<string, unknown>[]> {
  return page.evaluate(async ({ name, dbName }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
      const tx = db.transaction(name, 'readonly');
      const request = tx.objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  }, { name: store, dbName });
}

interface CloudMock {
  requests: { method: string; url: string; body: unknown }[];
  failNextGet: { value: boolean };
  getDelayMs: { value: number };
}

async function mockCloud(
  page: Page,
  owner: string,
  rows: { songs?: Record<string, unknown>[]; setlists?: Record<string, unknown>[] },
): Promise<CloudMock> {
  const requests: CloudMock['requests'] = [];
  const failNextGet = { value: false };
  const getDelayMs = { value: 0 };

  await page.route(`**/${SUPABASE_HOST}/auth/v1/**`, async (route) => {
    const request = route.request();
    if (request.method() !== 'OPTIONS') {
      requests.push({ method: request.method(), url: request.url(), body: request.postData() ? request.postDataJSON() : null });
    }
    await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({}) });
  });

  await page.route(`**/${SUPABASE_HOST}/rest/v1/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS, body: '' });
      return;
    }
    requests.push({ method: request.method(), url: request.url(), body: request.postData() ? request.postDataJSON() : null });

    if (request.method() === 'GET') {
      if (failNextGet.value) {
        failNextGet.value = false;
        await route.fulfill({ status: 500, headers: CORS, body: JSON.stringify({ message: 'falha simulada' }) });
        return;
      }
      // Simula o RLS: só devolve linhas do dono da sessão.
      const requestedUser = url.searchParams.get('user_id')?.replace('eq.', '');
      const table = url.pathname.split('/').pop() ?? '';
      const tableRows = table === 'songs' ? rows.songs : table === 'setlists' ? rows.setlists : [];
      const visible = requestedUser === owner ? (tableRows ?? []) : [];
      if (getDelayMs.value > 0) {
        await new Promise((resolve) => setTimeout(resolve, getDelayMs.value));
      }
      await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify(visible) });
      return;
    }
    await route.fulfill({ status: 201, headers: CORS, body: '' });
  });

  return { requests, failNextGet, getDelayMs };
}

const remoteRow = (
  id: string,
  song: Record<string, unknown>,
  updatedAt: number,
  deletedAt: number | null = null,
) => ({
  id,
  data: song,
  updated_at: new Date(updatedAt).toISOString(),
  deleted_at: deletedAt ? new Date(deletedAt).toISOString() : null,
});

test('PROBE: exclusão remota mais nova preserva a edição local como cópia de conflito', async ({ page }) => {
  const now = Date.now();
  const localId = 'song_550e8400-e29b-41d4-a716-446655440010';
  await seedSongs(page, [makeSong(localId, 'Edição local não enviada', now - 5000)]);
  await mockCloud(page, USER_A, {
    songs: [
      remoteRow(
        '550e8400-e29b-41d4-a716-446655440010',
        makeSong(localId, 'Apagada em outro aparelho', now),
        now,
        now,
      ),
    ],
  });

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });

  const accountDb = `music-notation:${USER_A}`;
  const songs = await readStore(page, 'songs', accountDb);
  const conflicts = (await readStore(page, 'meta', accountDb)).filter((row) =>
    String(row.key).startsWith('conflict:'),
  );
  // Corrigido: a linha local some, mas a edição fica guardada como conflito.
  expect(songs.some((song) => song.id === localId)).toBe(false);
  expect(conflicts).toHaveLength(1);
  expect(
    (conflicts[0].value as { data: { title: string } }).data.title,
  ).toBe('Edição local não enviada');
});

test('PROBE: apagar dados deste aparelho é durável e encerra a sessão', async ({ page }) => {
  const now = Date.now();
  const localId = 'song_660e8400-e29b-41d4-a716-446655440011';
  await seedSongs(page, [makeSong(localId, 'Local antiga', now - 5000)]);
  const cloud = await mockCloud(page, USER_A, {
    songs: [
      remoteRow(
        '660e8400-e29b-41d4-a716-446655440011',
        makeSong(localId, 'Da nuvem', now),
        now,
      ),
    ],
  });
  page.on('dialog', (dialog) => void dialog.accept());

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: 'Apagar dados deste aparelho' }).click();

  // Corrigido: limpa este aparelho e encerra a sessão, sem baixar de volta.
  await expect
    .poll(async () => (await readStore(page, 'songs', `music-notation:${USER_A}`)).length)
    .toBe(0);
  await expect(
    page.getByRole('button', { name: 'Enviar link de acesso' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Sincronizar agora' }),
  ).toBeDisabled();
  await expect
    .poll(async () => (await readStore(page, 'songs')).length, { timeout: 3000 })
    .toBe(0);

  // Reentrar na mesma conta não baixa nada sozinho: a escolha ficou recusada.
  await setSession(page, USER_A, 'a@example.com', null);
  await expect(page.getByText('Sincronização desligada')).toBeVisible();
  const restGets = () =>
    cloud.requests.filter(
      (request) => request.method === 'GET' && request.url.includes('/rest/v1/'),
    ).length;
  const before = restGets();
  await page.waitForTimeout(800);
  expect(restGets(), 'sem GET automático depois de reentrar').toBe(before);
  await page.getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByText('Crie a primeira música do seu repertório.')).toBeVisible();

  // A cópia na nuvem continua: só uma ativação explícita baixa de novo.
  await page.getByRole('link', { name: 'Conta', exact: true }).click();
  await page.getByRole('button', { name: 'Ativar sincronização' }).click();
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByText('Da nuvem')).toBeVisible();
});

// Achado da Vera: se a limpeza acontece com um sync em andamento, a resposta
// atrasada gravava a música de volta. Corrigido com época de sync + banco fixo
// no início do ciclo: o ciclo em voo é descartado e nada reaparece.
test('PROBE: apagar dados durante uma sincronização em andamento', async ({ page }) => {
  const now = Date.now();
  const localId = 'song_bb0e8400-e29b-41d4-a716-446655440016';
  await seedSongs(page, [makeSong(localId, 'Local', now - 5000)]);
  const cloud = await mockCloud(page, USER_A, {
    songs: [
      remoteRow(
        'bb0e8400-e29b-41d4-a716-446655440016',
        makeSong(localId, 'Chega da nuvem devagar', now),
        now,
      ),
    ],
  });
  cloud.getDelayMs.value = 1500;
  page.on('dialog', (dialog) => void dialog.accept());

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizando…').first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Apagar dados deste aparelho' }).click();

  // Espera a sincronização em voo terminar de escrever.
  await page.waitForTimeout(4000);
  const accountSongs = await readStore(page, 'songs', `music-notation:${USER_A}`);
  const anonymousSongs = await readStore(page, 'songs');
  expect({
    account: accountSongs.length,
    anonymous: anonymousSongs.length,
  }).toEqual({ account: 0, anonymous: 0 });
});

test('PROBE: dados locais da conta A ficam invisíveis para a conta B no mesmo aparelho', async ({ page }) => {
  const now = Date.now();
  const localId = 'song_770e8400-e29b-41d4-a716-446655440012';
  await seedSongs(page, [makeSong(localId, 'Biblioteca da conta A', now - 5000)]);
  await mockCloud(page, USER_A, {
    songs: [
      remoteRow(
        '770e8400-e29b-41d4-a716-446655440012',
        makeSong(localId, 'Versão sincronizada da conta A', now),
        now,
      ),
    ],
  });

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Cópias de conflito')).toBeVisible();

  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enviar link de acesso' })).toBeVisible();

  // Sair não apaga o banco da conta A.
  const aSongs = await readStore(page, 'songs', `music-notation:${USER_A}`);
  expect(aSongs.some((song) => song.id === localId)).toBe(true);

  await setSession(page, USER_B, 'b@example.com', 'accepted');
  await page.getByRole('link', { name: 'Biblioteca' }).click();
  // Corrigido: a conta B não vê a biblioteca local da conta A.
  await expect(
    page.getByText('Crie a primeira música do seu repertório.'),
  ).toBeVisible();
  await expect(page.getByText('Versão sincronizada da conta A')).toHaveCount(0);

  // Nem lápides nem conflitos de A aparecem no banco local de B.
  const bMeta = await readStore(page, 'meta', `music-notation:${USER_B}`);
  expect(bMeta.filter((row) => String(row.key).startsWith('conflict:'))).toHaveLength(0);
  expect(JSON.stringify(bMeta)).not.toContain('770e8400-e29b-41d4-a716-446655440012');

  await page.getByRole('link', { name: 'Conta', exact: true }).click();
  await expect(page.getByText('Cópias de conflito')).toHaveCount(0);
});

test('PROBE: entrar migra os dados anônimos sem perder nada e limpa o espaço anônimo', async ({ page }) => {
  const localId = 'song_aa0e8400-e29b-41d4-a716-446655440015';
  await seedSongs(page, [makeSong(localId, 'Criada sem conta', Date.now() - 1000)]);
  await mockCloud(page, USER_A, {});

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });

  const accountSongs = await readStore(page, 'songs', `music-notation:${USER_A}`);
  expect(accountSongs.some((song) => song.id === localId)).toBe(true);
  expect(await readStore(page, 'songs')).toHaveLength(0);

  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enviar link de acesso' })).toBeVisible();
  await page.getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByText('Crie a primeira música do seu repertório.')).toBeVisible();
  // A conta A continua com a música depois de sair.
  expect(
    (await readStore(page, 'songs', `music-notation:${USER_A}`)).some(
      (song) => song.id === localId,
    ),
  ).toBe(true);
});

test('PROBE: offline mantém o uso local, mostra Offline e volta a sincronizar', async ({ page }) => {
  const localId = 'song_880e8400-e29b-41d4-a716-446655440013';
  await seedSongs(page, [makeSong(localId, 'Música offline')]);
  await mockCloud(page, USER_A, {});

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.context().setOffline(true);
  await expect(page.getByText('Offline', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sincronizar agora' })).toBeDisabled();

  await page.getByRole('link', { name: 'Biblioteca' }).click();
  await expect(page.getByText('Música offline')).toBeVisible();

  await page.context().setOffline(false);
  await page.getByRole('link', { name: 'Conta' }).click();
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({ timeout: 10_000 });
});

test('PROBE: erro de rede aparece no estado e no banner', async ({ page }) => {
  await seedSongs(page, [makeSong('song_990e8400-e29b-41d4-a716-446655440014', 'Erro')]);
  const cloud = await mockCloud(page, USER_A, {});
  cloud.failNextGet.value = true;

  await page.goto('/#/conta');
  await setSession(page, USER_A, 'a@example.com', 'accepted');
  await expect(page.getByText('Erro ao sincronizar', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/Falha ao sincronizar/)).toBeVisible();
});
