import { expect, test, type Page } from '@playwright/test';

/**
 * Login e sincronização com um Supabase falso de rede (page.route).
 * Nenhuma chamada real sai do teste; a publishable key do .env.local é pública.
 */

const SUPABASE_HOST = 'pfddtbdrpwyrlrqxyufk.supabase.co';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const USER_EMAIL = 'musico@example.com';
const AUTH_STORAGE_KEY = `sb-${SUPABASE_HOST.split('.')[0]}-auth-token`;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': '*',
  'content-type': 'application/json',
};

/** JWT sintático: o supabase-js lê o payload para checar validade. */
function fakeJwt(exp: number): string {
  const part = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return [
    part({ alg: 'HS256', typ: 'JWT' }),
    part({
      sub: USER_ID,
      email: USER_EMAIL,
      role: 'authenticated',
      aud: 'authenticated',
      exp,
    }),
    'assinatura-falsa',
  ].join('.');
}

function session() {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: fakeJwt(expiresAt),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: 'fake-refresh-token',
    user: {
      id: USER_ID,
      email: USER_EMAIL,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

async function seedSession(page: Page, uploadChoice?: 'accepted' | 'declined') {
  await page.addInitScript(
    ({ key, value, choice, userId }) => {
      localStorage.setItem(key, JSON.stringify(value));
      if (choice) localStorage.setItem(`cifras.cloudUpload.${userId}`, choice);
    },
    {
      key: AUTH_STORAGE_KEY,
      value: session(),
      choice: uploadChoice,
      userId: USER_ID,
    },
  );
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
}

async function mockCloud(
  page: Page,
  rows: { songs?: Record<string, unknown>[]; setlists?: Record<string, unknown>[] },
): Promise<CloudMock> {
  const requests: CloudMock['requests'] = [];

  await page.route(`**/${SUPABASE_HOST}/auth/v1/**`, async (route) => {
    const request = route.request();
    if (request.method() !== 'OPTIONS') {
      requests.push({
        method: request.method(),
        url: request.url(),
        body: request.postData() ? request.postDataJSON() : null,
      });
    }
    await route.fulfill({
      status: 200,
      headers: CORS,
      body: JSON.stringify({}),
    });
  });

  await page.route(`**/${SUPABASE_HOST}/rest/v1/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS, body: '' });
      return;
    }
    requests.push({
      method: request.method(),
      url: request.url(),
      body: request.postData() ? request.postDataJSON() : null,
    });

    if (request.method() === 'GET') {
      const table = url.pathname.split('/').pop() ?? '';
      const tableRows = table === 'songs' ? rows.songs : rows.setlists;
      await route.fulfill({
        status: 200,
        headers: CORS,
        body: JSON.stringify(tableRows ?? []),
      });
      return;
    }

    // Upsert/insert: não devolve linhas (Prefer: return=minimal).
    await route.fulfill({ status: 201, headers: CORS, body: '' });
  });

  return { requests };
}

test('conta: magic link envia o pedido com criação de usuário', async ({ page }) => {
  const cloud = await mockCloud(page, {});
  // O addInitScript só roda em documento novo: entra no hash e recarrega.
  await page.goto('/#/conta');
  await page.reload();

  await page.getByLabel('Email').fill(USER_EMAIL);
  await page.getByRole('button', { name: 'Enviar link de acesso' }).click();

  await expect(page.getByText('Verifique seu email')).toBeVisible();
  const otp = cloud.requests.find((request) => request.url.includes('/otp'));
  expect(otp, 'pedido de magic link').toBeTruthy();
  expect(otp?.body).toMatchObject({ email: USER_EMAIL, create_user: true });
});

test('conta: sync empurra, puxa, guarda conflito e respeita tombstones', async ({
  page,
}) => {
  const now = Date.now();
  const localId = 'song_550e8400-e29b-41d4-a716-446655440000';
  const pushedId = 'song_660e8400-e29b-41d4-a716-446655440001';
  const pulledId = 'song_770e8400-e29b-41d4-a716-446655440002';
  const deletedId = 'song_880e8400-e29b-41d4-a716-446655440003';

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

  await seedSongs(page, [
    makeSong(localId, 'Versão local antiga', now - 2000),
    makeSong(pushedId, 'Só neste aparelho', now - 1000),
    makeSong(deletedId, 'Foi apagada na nuvem', now - 3000),
  ]);

  const cloud = await mockCloud(page, {
    songs: [
      remoteRow(
        '550e8400-e29b-41d4-a716-446655440000',
        makeSong(localId, 'Versão da nuvem', now),
        now,
      ),
      remoteRow(
        '770e8400-e29b-41d4-a716-446655440002',
        makeSong(pulledId, 'Veio da nuvem', now),
        now,
      ),
      remoteRow(
        '880e8400-e29b-41d4-a716-446655440003',
        makeSong(deletedId, 'Foi apagada na nuvem', now - 3000),
        now - 3000,
        now,
      ),
    ],
  });

  await seedSession(page, 'accepted');

  // O addInitScript só roda em documento novo: entra no hash e recarrega.
  await page.goto('/#/conta');
  await page.reload();
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  // Toda leitura filtra pelo próprio usuário (RLS + defesa no cliente).
  const reads = cloud.requests.filter((request) => request.method === 'GET');
  expect(reads.length).toBeGreaterThan(0);
  for (const read of reads) {
    expect(read.url).toContain(`user_id=eq.${USER_ID}`);
  }

  // Push do item local, com user_id no corpo, nunca service_role.
  const pushed = cloud.requests.find(
    (request) =>
      request.method === 'POST' &&
      request.url.includes('/rest/v1/songs') &&
      JSON.stringify(request.body).includes(pushedId),
  );
  expect(pushed, 'upsert da música local').toBeTruthy();
  expect(pushed?.body).toMatchObject({ user_id: USER_ID });
  expect(JSON.stringify(cloud.requests)).not.toContain('service_role');

  // Estado local da conta (banco isolado por usuário): conflito guardado,
  // remoto puxado e tombstone aplicado.
  const accountDb = `music-notation:${USER_ID}`;
  const songs = await readStore(page, 'songs', accountDb);
  const byId = new Map(songs.map((song) => [song.id as string, song]));
  expect(byId.get(localId)?.title).toBe('Versão da nuvem');
  expect(byId.has(pulledId)).toBe(true);
  expect(byId.has(deletedId)).toBe(false);

  const conflicts = (await readStore(page, 'meta', accountDb))
    .filter((row) => String(row.key).startsWith('conflict:'))
    .map((row) => row.value as { kind: string; itemId: string; data: { title: string } });
  // Dois conflitos: a versão sobrescrita e a versão apagada pela lápide remota.
  expect(conflicts).toHaveLength(2);
  expect(conflicts.every((conflict) => conflict.kind === 'song')).toBe(true);
  expect(
    conflicts.find((conflict) => conflict.itemId === localId)?.data.title,
  ).toBe('Versão local antiga');
  expect(
    conflicts.find((conflict) => conflict.itemId === deletedId)?.data.title,
  ).toBe('Foi apagada na nuvem');

  await expect(page.getByText(/2 cópia\(s\) de conflito/)).toBeVisible();
});

test('conta: primeiro login pergunta antes de enviar a biblioteca', async ({
  page,
}) => {
  // Semeia antes de haver sessão: com a biblioteca já cheia, o app pergunta.
  await seedSongs(page, [
    makeSong('song_990e8400-e29b-41d4-a716-446655440004', 'Local'),
  ]);
  await seedSession(page);
  const cloud = await mockCloud(page, {});

  // O addInitScript só roda em documento novo: entra no hash e recarrega.
  await page.goto('/#/conta');
  await page.reload();
  await expect(
    page.getByText('Enviar sua biblioteca local para a nuvem?'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Continuar só local' }).click();
  await expect(page.getByText('Sincronização desligada')).toBeVisible();
  expect(
    cloud.requests.filter((request) => request.method === 'POST'),
    'nada é enviado sem confirmar',
  ).toHaveLength(0);

  await page.getByRole('button', { name: 'Ativar sincronização' }).click();
  await expect(page.getByText('Sincronizado', { exact: true })).toBeVisible({
    timeout: 10_000,
  });
});

test('conta: sair mantém os dados locais', async ({ page }) => {
  await seedSongs(page, [
    makeSong('song_aa0e8400-e29b-41d4-a716-446655440005', 'Fica'),
  ]);
  await mockCloud(page, {});
  await seedSession(page, 'accepted');

  // O addInitScript só roda em documento novo: entra no hash e recarrega.
  await page.goto('/#/conta');
  await page.reload();
  await expect(page.getByText('Conectado como')).toBeVisible();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Enviar link de acesso' })).toBeVisible();
  // Os dados ficam no espaço da conta, não no anônimo.
  const songs = await readStore(page, 'songs', `music-notation:${USER_ID}`);
  expect(songs.some((song) => song.id === 'song_aa0e8400-e29b-41d4-a716-446655440005')).toBe(true);
  expect(await readStore(page, 'songs')).toHaveLength(0);
});

test('conta: apagar dados deste aparelho limpa o IndexedDB', async ({
  page,
}) => {
  await seedSongs(page, [
    makeSong('song_bb0e8400-e29b-41d4-a716-446655440006', 'Some'),
  ]);
  await mockCloud(page, {});
  await seedSession(page, 'accepted');
  page.on('dialog', (dialog) => void dialog.accept());

  // O addInitScript só roda em documento novo: entra no hash e recarrega.
  await page.goto('/#/conta');
  await page.reload();
  await page
    .getByRole('button', { name: 'Apagar dados deste aparelho' })
    .click();

  await expect
    .poll(async () => (await readStore(page, 'songs', `music-notation:${USER_ID}`)).length)
    .toBe(0);
  // A ação é durável: encerra a sessão e não deixa o sync baixar de volta.
  await expect(page.getByRole('button', { name: 'Enviar link de acesso' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sincronizar agora' })).toBeDisabled();
  expect(await readStore(page, 'songs')).toHaveLength(0);
});
