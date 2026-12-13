import { expect, test, type Page } from '@playwright/test';

/**
 * Sondas de regressao da rodada estrutural do palco.
 * Nao substituem o harness de aceite (mobile.spec.ts): cobrem riscos que ele
 * nao mede: perda de secao, rolagem dupla, toque acidental, barra cobrindo
 * conteudo, sobreposicao de controles e navegacao do setlist.
 */

const C_MAJOR = { tonic: { letter: 'C', accidental: 0 }, prefer: 'sharp' } as const;

function makeSong(id: string, title: string, sectionCount = 6) {
  const token = (degree: number) => ({
    id: `${id}-tok-${degree}`,
    raw: String(degree),
    source: 'nashville',
    nashville: { degree, accidental: 0, suffix: null, bass: null },
    valid: true,
    error: null,
  });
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
    sections: Array.from({ length: sectionCount }, (_, s) => ({
      id: `${id}-sec-${s}`,
      name: `Seção ${s + 1}`,
      keyOverride: null,
      repeat: null,
      lines: Array.from({ length: 4 }, (_, l) => ({
        id: `${id}-line-${s}-${l}`,
        updatedAt: 0,
        tokens: [1, 4, 5, 6, 2].map(token),
      })),
    })),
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

async function openStage(page: Page, songId = 'reg-song', query = '') {
  await page.goto(`/#/performance/${songId}${query}`);
  await page.getByRole('region', { name: /modo palco/i }).waitFor();
}

const controls = (page: Page) =>
  page.getByRole('navigation', { name: 'Controles do palco' });

test('nenhuma seção é perdida e a última é alcançável', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão seções', 6) }]);
  await openStage(page);
  await expect(page.getByRole('heading', { name: /Seção \d/ })).toHaveCount(6);

  const region = page.getByRole('region', { name: /modo palco/i });
  await region.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const layout = await page.evaluate(() => {
    const stage = document.querySelector('[role="region"]');
    const bar = document.querySelector('nav[aria-label="Controles do palco"]');
    const sections = Array.from(document.querySelectorAll('[role="region"] section'));
    const last = sections[sections.length - 1];
    const lastRect = last?.getBoundingClientRect();
    const barRect = bar?.getBoundingClientRect();
    return {
      sections: sections.length,
      orientation: window.innerWidth > window.innerHeight ? 'paisagem' : 'retrato',
      lastRight: lastRect ? Math.round(lastRect.right) : 0,
      lastBottom: lastRect ? Math.round(lastRect.bottom) : 0,
      barLeft: barRect ? Math.round(barRect.left) : 0,
      barTop: barRect ? Math.round(barRect.top) : 0,
      scrollable: stage ? stage.scrollHeight > stage.clientHeight : false,
      stageScrollTop: stage ? Math.round(stage.scrollTop) : -1,
    };
  });
  expect(layout.sections, 'seções renderizadas').toBe(6);
  if (layout.orientation === 'paisagem') {
    expect(
      layout.lastRight,
      `última seção termina em ${layout.lastRight}px, trilho começa em ${layout.barLeft}px`,
    ).toBeLessThanOrEqual(layout.barLeft + 1);
  } else {
    expect(
      layout.lastBottom,
      `última seção termina em ${layout.lastBottom}px, barra começa em ${layout.barTop}px`,
    ).toBeLessThanOrEqual(layout.barTop + 1);
  }
  if (layout.scrollable) {
    expect(layout.stageScrollTop, 'a área do palco precisa rolar').toBeGreaterThan(0);
  }
});

test('rolagem única: a página não rola junto com o palco', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão rolagem') }]);
  await openStage(page);
  const region = page.getByRole('region', { name: /modo palco/i });
  await region.evaluate((element) => {
    element.scrollTop = element.scrollHeight / 2;
  });
  const result = await page.evaluate(() => ({
    windowY: window.scrollY,
    regionY: Math.round(document.querySelector<HTMLElement>('[role="region"]')?.scrollTop ?? 0),
    bodyOverflow: getComputedStyle(document.body).overflow,
    pageOverflow: getComputedStyle(document.querySelector('[data-theme="stage"]') as HTMLElement)
      .overflow,
    horizontal:
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(result.windowY, 'a janela não deve rolar').toBe(0);
  expect(result.regionY, 'a região do palco deve rolar').toBeGreaterThan(0);
  expect(result.pageOverflow, 'a página do palco segura a rolagem').toBe('hidden');
  expect(result.horizontal, 'sem rolagem horizontal').toBeLessThanOrEqual(0);
});

test('toque no capo muda só o capo', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão toque') }]);
  await openStage(page);
  const keyBefore = await page.locator('header').innerText();
  await page.getByRole('button', { name: /^Capo \d/ }).click();
  for (const name of ['Diminuir capo', 'Aumentar capo']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box?.width ?? 0, `${name} largura`).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0, `${name} altura`).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole('button', { name: 'Aumentar capo' }).click();
  const keyAfter = await page.locator('header').innerText();
  await expect(page.getByRole('button', { name: /^Capo 1/ })).toBeVisible();
  expect(keyAfter.match(/Tom \S+/)?.[0], 'tom não muda ao mexer no capo').toBe(
    keyBefore.match(/Tom \S+/)?.[0],
  );
  expect(keyAfter, 'a forma acompanha o capo').toContain('Forma B');
  await expect(page.getByRole('button', { name: 'Travar controles' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('travar bloqueia transpor e capo', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão trava') }]);
  await openStage(page);
  await page.getByRole('button', { name: 'Travar controles' }).click();
  await expect(page.getByRole('button', { name: 'Destravar controles' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Transpor um semitom acima' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Capo \d/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Destravar controles' }).click();
  await expect(page.getByRole('button', { name: 'Transpor um semitom acima' })).toBeEnabled();
});

test('gaveta abre sem ação destrutiva', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão gaveta') }]);
  await openStage(page);
  await page.getByRole('button', { name: 'Abrir mais opções' }).click();
  const drawer = page.getByRole('region', { name: 'Mais controles' });
  await expect(drawer).toBeVisible();
  const favoriteButton = drawer.getByRole('button', { name: /favoritos/i });
  await expect(favoriteButton).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Alternar qual forma fica grande' })).toBeVisible();
  const destructive = await drawer
    .locator('button')
    .evaluateAll((buttons) =>
      buttons.filter((button) =>
        /excluir|remover|apagar|deletar|delete/i.test(
          `${button.getAttribute('aria-label') ?? ''} ${button.textContent ?? ''}`,
        ),
      ).length,
    );
  expect(destructive, 'ações destrutivas na gaveta').toBe(0);
  const keyBefore = await page.locator('header').innerText();
  await favoriteButton.click();
  const keyAfter = await page.locator('header').innerText();
  expect(keyAfter, 'favoritar não muda tom nem capo').toBe(keyBefore);
});

test('controles não se sobrepõem e respeitam o viewport', async ({ page }) => {
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão alvos') }]);
  await openStage(page);
  const boxes = await controls(page)
    .locator('button')
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          name: (button.getAttribute('aria-label') || '').slice(0, 30),
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        };
      }),
    );
  expect(boxes.length, 'controles da barra').toBe(5);
  for (const box of boxes) {
    expect(box.width, `${box.name} largura`).toBeGreaterThanOrEqual(56);
    expect(box.height, `${box.name} altura`).toBeGreaterThanOrEqual(56);
    expect(box.left).toBeGreaterThanOrEqual(-1);
    expect(box.right).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth) + 1);
    expect(box.bottom).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight) + 1);
  }
  const sorted = [...boxes].sort((a, b) => a.left - b.left || a.top - b.top);
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    const overlaps =
      previous.left < current.right &&
      current.left < previous.right &&
      previous.top < current.bottom &&
      current.top < previous.bottom;
    expect(overlaps, `${previous.name} sobrepõe ${current.name}`).toBe(false);
  }
});

test('setlist: próxima e anterior preservam o item', async ({ page }) => {
  const now = Date.now();
  await seed(page, [
    { store: 'songs', value: makeSong('song-a', 'Primeira do set') },
    { store: 'songs', value: makeSong('song-b', 'Segunda do set') },
    {
      store: 'setlists',
      value: {
        id: 'set-1',
        name: 'Set de teste',
        createdAt: now,
        updatedAt: now,
        items: [
          { id: 'item-a', songId: 'song-a', order: 0, keyOverride: null, capoOverride: null },
          { id: 'item-b', songId: 'song-b', order: 1, keyOverride: null, capoOverride: null },
        ],
      },
    },
  ]);
  await openStage(page, 'song-a', '?setlistItem=item-a');
  await expect(page.locator('header')).toContainText('Primeira do set');
  await page.getByRole('button', { name: 'Próxima música do setlist' }).click();
  await expect(page.locator('header')).toContainText('Segunda do set');
  expect(page.url()).toContain('setlistItem=item-b');
  await page.getByRole('button', { name: 'Música anterior do setlist' }).click();
  await expect(page.locator('header')).toContainText('Primeira do set');
  expect(page.url()).toContain('setlistItem=item-a');
});

test('interações não geram erro de console', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  await seed(page, [{ store: 'songs', value: makeSong('reg-song', 'Regressão console') }]);
  await openStage(page);
  await page.getByRole('button', { name: 'Transpor um semitom acima' }).click();
  await page.getByRole('button', { name: /^Capo \d/ }).click();
  await page.getByRole('button', { name: 'Aumentar capo' }).click();
  await page.getByRole('button', { name: 'Diminuir capo' }).click();
  await page.getByRole('button', { name: 'Travar controles' }).click();
  await page.getByRole('button', { name: 'Destravar controles' }).click();
  await page.getByRole('button', { name: 'Abrir mais opções' }).click();
  await page.getByRole('button', { name: 'Fechar mais opções' }).click();
  await page.waitForTimeout(300);
  expect(errors, `erros de console:\n${errors.join('\n')}`).toEqual([]);
});
