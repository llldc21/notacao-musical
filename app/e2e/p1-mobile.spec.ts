import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Aceite mobile da fatia P1: editor, setlist e biblioteca.
 * Roda nos 5 viewports do playwright.config.ts.
 * O palco aceito continua coberto por mobile.spec.ts e regressao.spec.ts.
 */

const C_MAJOR = { tonic: { letter: 'C', accidental: 0 }, prefer: 'sharp' } as const;
const D_MAJOR = { tonic: { letter: 'D', accidental: 0 }, prefer: 'sharp' } as const;

function makeSong(id: string, title: string) {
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
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sections: [
      {
        id: `${id}-sec-1`,
        name: 'Refrão',
        keyOverride: null,
        repeat: null,
        lines: [{ id: `${id}-line-1`, updatedAt: 0, tokens: [] }],
      },
    ],
  };
}

interface SeedItem {
  store: 'songs' | 'setlists';
  value: Record<string, unknown>;
}

async function seed(page: Page, items: SeedItem[]) {
  await page.goto('/');
  await page.getByText('Crie a primeira música do seu repertório.').waitFor();
  await page.evaluate(async (records) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('music-notation', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const record of records) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(record.store, 'readwrite');
        tx.objectStore(record.store).put(record.value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    db.close();
  }, items);
}

async function openEditor(page: Page, songId = 'p1-song') {
  await page.goto(`/#/editor/${songId}`);
  await page.getByRole('textbox', { name: /Acordes da linha 1/ }).waitFor();
}

const lineInput = (page: Page) =>
  page.getByRole('textbox', { name: /Acordes da linha 1/ });

async function tokensInDb(page: Page, songId: string): Promise<number> {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('music-notation', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const song = await new Promise<{
      sections: { lines: { tokens: unknown[] }[] }[];
    }>((resolve, reject) => {
      const tx = db.transaction('songs', 'readonly');
      const request = tx.objectStore('songs').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return song.sections.reduce(
      (total, section) =>
        total + section.lines.reduce((sum, line) => sum + line.tokens.length, 0),
      0,
    );
  }, songId);
}

interface Target {
  tag: string;
  name: string;
  w: number;
  h: number;
}

async function measureTargets(page: Page): Promise<Target[]> {
  return page.evaluate(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a, button, input, select, textarea, [role="button"]',
      ),
    );
    return elements
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== 'hidden' &&
          style.display !== 'none'
        );
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          name: (
            element.getAttribute('aria-label') ||
            element.textContent ||
            element.getAttribute('placeholder') ||
            ''
          )
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 48),
          w: Math.round(rect.width * 10) / 10,
          h: Math.round(rect.height * 10) / 10,
        };
      });
  });
}

function formatTargets(targets: Target[]): string {
  return targets.map((t) => `${t.tag} "${t.name}" ${t.w}x${t.h}px`).join('\n');
}

async function contrastViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((violation) => violation.id === 'color-contrast')
    .flatMap((violation) =>
      violation.nodes.map(
        (node) =>
          `${node.target.join(' ')}: ${node.failureSummary?.replace(/\n/g, ' ')}`,
      ),
    );
}

test('editor: autosave visível e persistente', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('p1-song', 'Autosave QA') }]);
  await openEditor(page);
  await lineInput(page).fill('1 4 5');
  await expect(page.getByText('Salvo', { exact: true }).first()).toBeVisible({
    timeout: 8000,
  });
  expect(await tokensInDb(page, 'p1-song'), 'acordes gravados').toBe(3);
  await page.reload();
  await page.getByRole('textbox', { name: /Acordes da linha 1/ }).waitFor();
  expect(await tokensInDb(page, 'p1-song'), 'acordes após recarregar').toBe(3);
  await expect(page.locator('[class*="chips"] [class*="chip"]')).toHaveCount(3);
});

test('editor: saída por link não perde rascunho', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('p1-song', 'Rascunho link') }]);
  await openEditor(page);
  await lineInput(page).fill('xyz');
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();
  await page.getByRole('link', { name: /^‹ Biblioteca$/ }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Ficar' }).click();
  await expect(page).toHaveURL(/editor\/p1-song/);
  await expect(lineInput(page)).toHaveValue('xyz');

  await page.getByRole('link', { name: /^‹ Biblioteca$/ }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Repertório' })).toBeVisible();

  await page.getByRole('button', { name: 'Mais ações de Rascunho link' }).click();
  await page.getByRole('link', { name: 'Editar Rascunho link' }).click();
  await expect(page.getByText('Rascunhos encontrados no diário local.')).toBeVisible();
  await page.getByRole('button', { name: 'Recuperar' }).click();
  await expect(lineInput(page)).toHaveValue('xyz');
});

test('editor: rascunho sobrevive ao voltar e ao histórico', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('p1-song', 'Rascunho histórico') }]);
  await openEditor(page);
  await lineInput(page).fill('xyz');
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();

  await page.evaluate(() => history.back());
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page).toHaveURL(/editor\/p1-song/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ficar' }).click();
  await expect(page).toHaveURL(/editor\/p1-song/);

  await page.evaluate(() => history.back());
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Repertório' })).toBeVisible();

  await page.evaluate(() => history.forward());
  await expect(page.getByText('Rascunhos encontrados no diário local.')).toBeVisible();
  await page.getByRole('button', { name: 'Recuperar' }).click();
  await expect(lineInput(page)).toHaveValue('xyz');
});

test('editor: voltar do navegador é bloqueado', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('p1-song', 'Bloqueio histórico') }]);
  await openEditor(page);
  await lineInput(page).fill('xyz');
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();

  await page.evaluate(() => history.back());
  const dialog = page.getByRole('alertdialog');
  await expect(
    dialog,
    'o botão voltar do navegador precisa ser bloqueado com alterações não salvas',
  ).toBeVisible();
  await expect(
    page,
    'a URL do editor precisa ser restaurada depois do voltar',
  ).toHaveURL(/editor\/p1-song/);

  await dialog.getByRole('button', { name: 'Ficar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/editor\/p1-song/);
  await expect(lineInput(page)).toHaveValue('xyz');

  // O guarda continua ativo depois de Ficar.
  await page.evaluate(() => history.back());
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/editor\/p1-song/);
  await dialog.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Repertório' })).toBeVisible();

  // Avançar de volta ao editor recupera o rascunho, sem perda.
  await page.evaluate(() => history.forward());
  await expect(page.getByText('Rascunhos encontrados no diário local.')).toBeVisible();
});

function seedSetlist(override: boolean) {
  const now = Date.now();
  return [
    { store: 'songs' as const, value: makeSong('p1-song', 'Música do set') },
    {
      store: 'setlists' as const,
      value: {
        id: 'p1-set',
        name: 'Set P1',
        createdAt: now,
        updatedAt: now,
        items: [
          {
            id: 'p1-item',
            songId: 'p1-song',
            order: 0,
            keyOverride: override ? D_MAJOR : null,
            capoOverride: override ? 2 : null,
          },
        ],
      },
    },
  ];
}

async function openSetlistDetail(page: Page) {
  await page.goto('/#/setlists');
  await page.getByRole('button', { name: 'Abrir' }).first().click();
  await page.getByRole('button', { name: 'Ajustar tom e capo' }).waitFor();
}

test('setlist: override ativo visível no estado colapsado', async ({ page }) => {
  await seed(page, seedSetlist(true));
  await openSetlistDetail(page);
  await expect(page.getByText(/Tom D · Capo 2ª/)).toBeVisible();
  await expect(page.getByText(/Ajuste ativo:.*Tom.*Capo/)).toBeVisible();
  await expect(page.locator('#override-p1-item')).toHaveCount(0);

  await page.getByRole('button', { name: 'Ajustar tom e capo' }).click();
  await expect(page.locator('#override-p1-item')).toBeVisible();
  await page.getByRole('button', { name: 'Usar original' }).click();
  await expect(page.getByText(/Ajuste ativo:/)).toHaveCount(0);
  await expect(page.getByText(/Tom C/).first()).toBeVisible();
});

test('setlist: sem override não mostra badge', async ({ page }) => {
  await seed(page, seedSetlist(false));
  await openSetlistDetail(page);
  await expect(page.getByText(/Tom C/).first()).toBeVisible();
  await expect(page.getByText(/Ajuste ativo:/)).toHaveCount(0);
});

test('biblioteca: um único destino principal por música', async ({ page }) => {
  await seed(page, [
    { store: 'songs', value: makeSong('p1-song', 'Primeira') },
    { store: 'songs', value: makeSong('p1-song-2', 'Segunda') },
  ]);
  await page.goto('/');
  const stageLinks = page.locator('a[href*="/performance/"]');
  await expect(stageLinks).toHaveCount(2);
  const hrefs = await stageLinks.evaluateAll((links) =>
    links.map((link) => link.getAttribute('href')),
  );
  expect(new Set(hrefs).size, 'sem destino duplicado').toBe(2);

  const titleLink = await page
    .getByText('Primeira', { exact: true })
    .evaluate((element) => element.closest('a') !== null);
  expect(titleLink, 'o título não é link para o palco').toBe(false);

  await page.getByRole('button', { name: 'Mais ações de Primeira' }).click();
  await expect(page.getByRole('link', { name: 'Editar Primeira' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Primeira.*favorit/i })).toBeVisible();
});

test('alvos de toque >= 44px em editor, setlist e biblioteca', async ({ page }) => {
  await seed(page, seedSetlist(true));
  const failures: string[] = [];

  await page.goto('/');
  const library = (await measureTargets(page)).filter((t) => t.w < 44 || t.h < 44);
  failures.push(...library.map((t) => `biblioteca ${t.tag} "${t.name}" ${t.w}x${t.h}`));

  await openEditor(page);
  const editor = (await measureTargets(page)).filter((t) => t.w < 44 || t.h < 44);
  failures.push(...editor.map((t) => `editor ${t.tag} "${t.name}" ${t.w}x${t.h}`));

  await openSetlistDetail(page);
  const setlist = (await measureTargets(page)).filter((t) => t.w < 44 || t.h < 44);
  failures.push(...setlist.map((t) => `setlist ${t.tag} "${t.name}" ${t.w}x${t.h}`));

  expect(failures, `alvos abaixo de 44px:\n${failures.join('\n')}`).toEqual([]);
});

test('contraste WCAG AA em editor, setlist e biblioteca', async ({ page }) => {
  await seed(page, seedSetlist(true));
  const results: Record<string, string[]> = {};

  await page.goto('/');
  results.biblioteca = await contrastViolations(page);

  await openEditor(page);
  results.editor = await contrastViolations(page);

  await openSetlistDetail(page);
  results.setlist = await contrastViolations(page);

  expect(
    results,
    `violações:\n${Object.entries(results)
      .map(([name, list]) => `${name}:\n${list.join('\n')}`)
      .join('\n')}`,
  ).toEqual({ biblioteca: [], editor: [], setlist: [] });
});

test('console limpo nas três telas', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  await seed(page, seedSetlist(true));
  await page.goto('/');
  await page.getByRole('button', { name: 'Mais ações de Música do set' }).click();
  await page.getByRole('link', { name: 'Editar Música do set' }).click();
  await page.getByRole('textbox', { name: /Acordes da linha 1/ }).fill('1 4 5');
  await expect(page.getByText('Salvo', { exact: true }).first()).toBeVisible({
    timeout: 8000,
  });
  await page.goto('/#/setlists');
  await page.getByRole('button', { name: 'Abrir' }).first().click();
  await page.getByRole('button', { name: 'Ajustar tom e capo' }).click();
  await page.waitForTimeout(300);
  expect(errors, `erros de console:\n${errors.join('\n')}`).toEqual([]);
});
