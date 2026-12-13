import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Aceite de "renomear seção" no editor, nos 5 viewports.
 * Cobre Enter, blur, Esc, nome vazio, nomes repetidos, persistência,
 * propagação para o palco, alvos, foco, rótulos e console.
 */

const C_MAJOR = { tonic: { letter: 'C', accidental: 0 }, prefer: 'sharp' } as const;

function makeSong(id: string, sectionNames: string[]) {
  return {
    id,
    schemaVersion: 1,
    title: 'Renomear QA',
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
    sections: sectionNames.map((name, index) => ({
      id: `${id}-sec-${index}`,
      name,
      keyOverride: null,
      repeat: null,
      lines: [
        {
          id: `${id}-line-${index}`,
          updatedAt: 0,
          tokens: [
            {
              id: `${id}-tok-${index}`,
              raw: '1',
              source: 'nashville',
              nashville: { degree: 1, accidental: 0, suffix: null, bass: null },
              valid: true,
              error: null,
            },
          ],
        },
      ],
    })),
  };
}

async function seed(page: Page, value: Record<string, unknown>) {
  await page.goto('/');
  await page.getByText('Crie a primeira música do seu repertório.').waitFor();
  await page.evaluate(async (song) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('music-notation', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('songs', 'readwrite');
      tx.objectStore('songs').put(song);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, value);
}

async function openEditor(page: Page, id = 'rn-song') {
  await page.goto(`/#/editor/${id}`);
  await page.getByRole('button', { name: /Renomear seção/ }).first().waitFor();
}

const renameButton = (page: Page, name: string) =>
  page.getByRole('button', { name: `Renomear seção ${name}` });

async function openRename(page: Page, name: string) {
  await renameButton(page, name).click();
  return page.getByRole('textbox', { name: `Novo nome da seção ${name}` });
}

async function waitSaved(page: Page) {
  await expect(page.getByText('Salvo', { exact: true }).first()).toBeVisible({
    timeout: 8000,
  });
}

async function sectionNameInDb(page: Page, id: string): Promise<string[]> {
  return page.evaluate(async (songId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('music-notation', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const song = await new Promise<{ sections: { name: string }[] }>(
      (resolve, reject) => {
        const tx = db.transaction('songs', 'readonly');
        const request = tx.objectStore('songs').get(songId);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return song.sections.map((section) => section.name);
  }, id);
}

test('renomear seção: Enter salva, persiste e aparece no palco', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);
  const input = await openRename(page, 'Refrão');
  await input.fill('Refrão 2');
  await input.press('Enter');

  await expect(page.getByRole('heading', { name: 'Refrão 2' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Novo nome da seção/ })).toHaveCount(0);
  await waitSaved(page);
  expect(await sectionNameInDb(page, 'rn-song'), 'persistido no IndexedDB').toEqual([
    'Refrão 2',
  ]);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Refrão 2' })).toBeVisible();

  await page.goto('/#/performance/rn-song');
  const stage = page.getByRole('region', { name: /modo palco/i });
  await expect(stage.getByRole('heading', { name: 'Refrão 2' })).toBeVisible();
});

test('renomear seção: blur salva', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);
  const input = await openRename(page, 'Refrão');
  await input.fill('Ponte');
  await input.evaluate((element) => (element as HTMLInputElement).blur());

  await expect(page.getByRole('heading', { name: 'Ponte' })).toBeVisible();
  await waitSaved(page);
  expect(await sectionNameInDb(page, 'rn-song')).toEqual(['Ponte']);
});

test('renomear seção: Esc cancela', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);
  const input = await openRename(page, 'Refrão');
  await input.fill('Não salvar');
  await input.press('Escape');

  await expect(page.getByRole('heading', { name: 'Refrão' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Novo nome da seção/ })).toHaveCount(0);
  await page.waitForTimeout(900);
  expect(await sectionNameInDb(page, 'rn-song')).toEqual(['Refrão']);
});

test('renomear seção: nome vazio mantém o antigo', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);
  const input = await openRename(page, 'Refrão');
  await input.fill('   ');
  await input.press('Enter');

  await expect(page.getByRole('heading', { name: 'Refrão' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Novo nome da seção/ })).toHaveCount(0);
  await page.waitForTimeout(900);
  expect(await sectionNameInDb(page, 'rn-song')).toEqual(['Refrão']);
});

test('renomear seção: nomes repetidos são permitidos', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão', 'Ponte']));
  await openEditor(page);

  let input = await openRename(page, 'Refrão');
  await input.fill('Parte A');
  await input.press('Enter');
  input = await openRename(page, 'Ponte');
  await input.fill('Parte A');
  await input.press('Enter');

  await expect(page.getByRole('heading', { name: 'Parte A' })).toHaveCount(2);
  await waitSaved(page);
  expect(await sectionNameInDb(page, 'rn-song')).toEqual(['Parte A', 'Parte A']);
});

test('renomear seção: alvos, foco e rótulos acessíveis', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);

  const triggerBox = await renameButton(page, 'Refrão').boundingBox();
  expect(triggerBox?.width ?? 0, 'largura do gatilho').toBeGreaterThanOrEqual(44);
  expect(triggerBox?.height ?? 0, 'altura do gatilho').toBeGreaterThanOrEqual(44);

  const input = await openRename(page, 'Refrão');
  await expect(renameButton(page, 'Refrão')).toHaveAttribute('aria-expanded', 'true');
  await expect(input).toBeFocused();
  const inputBox = await input.boundingBox();
  expect(inputBox?.height ?? 0, 'altura do campo').toBeGreaterThanOrEqual(44);

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const names = axe.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id} ${node.target.join(' ')}: ${node.failureSummary?.replace(/\n/g, ' ')}`,
    ),
  );
  expect(names, `violações axe:\n${names.join('\n')}`).toEqual([]);
});

test('renomear seção: foco volta ao gatilho depois de salvar e cancelar', async ({ page }) => {
  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);

  let input = await openRename(page, 'Refrão');
  await input.fill('Refrão 2');
  await input.press('Enter');
  const afterSave = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    name: document.activeElement?.getAttribute('aria-label'),
  }));

  input = await openRename(page, 'Refrão 2');
  await input.press('Escape');
  const afterCancel = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    name: document.activeElement?.getAttribute('aria-label'),
  }));

  expect(afterSave, 'foco depois de salvar').toEqual({
    tag: 'BUTTON',
    name: 'Renomear seção Refrão 2',
  });
  expect(afterCancel, 'foco depois de cancelar').toEqual({
    tag: 'BUTTON',
    name: 'Renomear seção Refrão 2',
  });
});

test('renomear seção: console limpo', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  await seed(page, makeSong('rn-song', ['Refrão']));
  await openEditor(page);
  let input = await openRename(page, 'Refrão');
  await input.fill('Entrada');
  await input.press('Enter');
  input = await openRename(page, 'Entrada');
  await input.fill('Ignorado');
  await input.press('Escape');
  await page.waitForTimeout(300);
  expect(errors, `erros de console:\n${errors.join('\n')}`).toEqual([]);
});
