import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

mkdirSync('test-results/evidence', { recursive: true });

/**
 * Aceite mobile do modo palco.
 * Cada teste mede um criterio nos 5 viewports definidos em playwright.config.ts.
 * Os numeros medidos entram na mensagem de falha para servir de evidencia.
 */

const SONG_ID = 'seed-song';

const C_MAJOR = {
  tonic: { letter: 'C', accidental: 0 },
  prefer: 'sharp',
} as const;

function token(degree: number, raw: string) {
  return {
    id: `tok-${degree}-${raw}`,
    raw,
    source: 'nashville',
    nashville: { degree, accidental: 0, suffix: null, bass: null },
    valid: true,
    error: null,
  };
}

/** Musica longa: forca o auto-ajuste de fonte e o caminho de overflow. */
function longSong() {
  const sections = Array.from({ length: 6 }, (_, s) => ({
    id: `sec-${s}`,
    name: `Seção ${s + 1}`,
    keyOverride: null,
    repeat: s === 0 ? 2 : null,
    lines: Array.from({ length: 4 }, (_, l) => ({
      id: `line-${s}-${l}`,
      updatedAt: 0,
      tokens: [
        token(1, '1'),
        token(4, '4'),
        token(5, '5'),
        token(6, '6m'),
        token(2, '2'),
      ],
    })),
  }));

  return {
    id: SONG_ID,
    schemaVersion: 1,
    title: 'Música longa de teste',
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
    sections,
  };
}

/** Grava a musica no IndexedDB depois que o app abriu o banco. */
async function seedSong(page: Page) {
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
  }, longSong());
}

async function openStage(page: Page) {
  await seedSong(page);
  await page.goto(`/#/performance/${SONG_ID}`);
  await page.getByRole('region', { name: /modo palco/i }).waitFor();
}

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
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
  return targets
    .map((t) => `${t.tag} "${t.name}" ${t.w}x${t.h}px`)
    .join('\n');
}

interface LayoutMetrics {
  orientation: string;
  stageHeight: number;
  viewportHeight: number;
  headerHeight: number;
  outOfView: { name: string; right: number; bottom: number }[];
}

async function measureLayout(page: Page): Promise<LayoutMetrics> {
  return page.evaluate(() => {
    const region = document.querySelector('[role="region"]');
    const header = document.querySelector('header');
    const controlsBar = document.querySelector(
      'nav[aria-label="Controles do palco"]',
    );
    const controls = controlsBar
      ? Array.from(controlsBar.querySelectorAll<HTMLElement>('button, a'))
      : [];
    const outOfView = controls
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          name: (element.getAttribute('aria-label') || element.textContent || '')
            .trim()
            .slice(0, 40),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
        };
      })
      .filter(
        (item) =>
          item.right > window.innerWidth + 1 ||
          item.bottom > window.innerHeight + 1,
      );
    return {
      orientation: window.innerWidth > window.innerHeight ? 'paisagem' : 'retrato',
      stageHeight: region ? Math.round(region.getBoundingClientRect().height) : 0,
      viewportHeight: window.innerHeight,
      headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
      outOfView,
    };
  });
}

test.describe('aceite mobile do palco', () => {
  test('alvos de toque: todos >= 44px', async ({ page }) => {
    await openStage(page);
    const targets = await measureTargets(page);
    const small = targets.filter((t) => t.w < 44 || t.h < 44);
    expect(
      small,
      `alvos abaixo de 44px:\n${formatTargets(small)}\n\ntodos:\n${formatTargets(targets)}`,
    ).toEqual([]);
  });

  test('controles do palco >= 56px', async ({ page }) => {
    await openStage(page);
    const controls = await page.evaluate(() => {
      const bar = document.querySelector(
        'nav[aria-label="Controles do palco"]',
      );
      if (!bar) return [] as { name: string; w: number; h: number }[];
      return Array.from(bar.querySelectorAll<HTMLElement>('button')).map(
        (element) => {
          const rect = element.getBoundingClientRect();
          return {
            name: (
              element.getAttribute('aria-label') ||
              element.textContent ||
              ''
            )
              .trim()
              .replace(/\s+/g, ' ')
              .slice(0, 48),
            w: Math.round(rect.width * 10) / 10,
            h: Math.round(rect.height * 10) / 10,
          };
        },
      );
    });
    expect(
      controls.length,
      'a barra inferior de controles precisa existir e ter controles',
    ).toBeGreaterThanOrEqual(5);
    const small = controls.filter((c) => c.w < 56 || c.h < 56);
    expect(
      small,
      `controles do palco abaixo de 56px:\n${formatTargets(
        small.map((c) => ({ tag: 'button', ...c })),
      )}`,
    ).toEqual([]);
  });

  test('contraste WCAG AA', async ({ page }) => {
    await openStage(page);
    const stage = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const stageContrast = stage.violations.filter(
      (violation) => violation.id === 'color-contrast',
    );

    await page.goto('/');
    const library = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const libraryContrast = library.violations.filter(
      (violation) => violation.id === 'color-contrast',
    );

    const describe = (violations: typeof stageContrast) =>
      violations
        .flatMap((violation) =>
          violation.nodes.map(
            (node) =>
              `${node.target.join(' ')}: ${node.failureSummary?.replace(/\n/g, ' ')}`,
          ),
        )
        .join('\n');

    expect(
      { stage: describe(stageContrast), library: describe(libraryContrast) },
      `violacoes de contraste:\nPALCO:\n${describe(stageContrast)}\nBIBLIOTECA:\n${describe(libraryContrast)}`,
    ).toEqual({ stage: '', library: '' });
  });

  test('fonte do palco: acorde >= 28px, secundaria >= 18px', async ({ page }, testInfo) => {
    await openStage(page);
    const fonts = await page.evaluate(() => {
      const region = document.querySelector('[role="region"]');
      const spans = region
        ? Array.from(region.querySelectorAll<HTMLElement>('span'))
        : [];
      const pick = (needle: string) =>
        spans
          .filter((span) => span.className.includes(needle))
          .map((span) => ({
            text: span.textContent ?? '',
            size: parseFloat(getComputedStyle(span).fontSize),
          }));
      return { primary: pick('primary'), secondary: pick('secondary') };
    });

    const minPrimary = Math.min(...fonts.primary.map((f) => f.size));
    const minSecondary = Math.min(...fonts.secondary.map((f) => f.size));

    expect(fonts.primary.length, 'nenhum acorde principal renderizado').toBeGreaterThan(0);
    expect(fonts.secondary.length, 'nenhuma forma secundaria renderizada').toBeGreaterThan(0);
    console.log(
      `[${testInfo.project.name}] fonte minima: acorde ${minPrimary}px, secundaria ${minSecondary}px`,
    );
    expect(minPrimary, `menor acorde principal: ${minPrimary}px`).toBeGreaterThanOrEqual(28);
    expect(minSecondary, `menor forma secundaria: ${minSecondary}px`).toBeGreaterThanOrEqual(18);
  });

  test('cabecalho <= 35% da altura', async ({ page }, testInfo) => {
    await openStage(page);
    const ratio = await page.evaluate(() => {
      const header = document.querySelector('header');
      if (!header) return 1;
      return header.getBoundingClientRect().height / window.innerHeight;
    });
    console.log(`[${testInfo.project.name}] cabecalho: ${(ratio * 100).toFixed(1)}% da altura`);
    expect(
      Math.round(ratio * 1000) / 10,
      `cabecalho ocupa ${(ratio * 100).toFixed(1)}% da altura`,
    ).toBeLessThanOrEqual(35);
  });

  test('cabecalho mostra Tom, Capo e Forma dentro da tela', async ({ page }) => {
    await openStage(page);
    const header = page.locator('header');
    await expect(header).toContainText('Tom ');
    await expect(header).toContainText('Capo ');
    await expect(header).toContainText('Forma ');
    const clipped = await page.evaluate(() => {
      const width = window.innerWidth;
      const headerElement = document.querySelector('header');
      if (!headerElement) return [{ text: 'header ausente', right: width + 1 }];
      return Array.from(headerElement.querySelectorAll('span'))
        .map((span) => ({
          text: (span.textContent ?? '').trim().replace(/\s+/g, ' '),
          right: Math.round(span.getBoundingClientRect().right),
        }))
        .filter((item) => item.right > width + 1);
    });
    expect(
      clipped,
      `itens do cabecalho fora da tela: ${JSON.stringify(clipped)}`,
    ).toEqual([]);
  });

  test('zero acao destrutiva no modo performance', async ({ page }) => {
    await openStage(page);
    const destructive = await page.evaluate(() => {
      const elements = Array.from(
        document.querySelectorAll<HTMLElement>('button, a, [role="button"]'),
      );
      const pattern = /excluir|remover|apagar|deletar|delete/i;
      return elements
        .filter((element) => {
          const name = `${element.getAttribute('aria-label') ?? ''} ${
            element.textContent ?? ''
          }`;
          return (
            pattern.test(name) ||
            element.className.includes('danger') ||
            element.getAttribute('aria-label')?.toLowerCase().includes('remover')
          );
        })
        .map((element) => ({
          tag: element.tagName.toLowerCase(),
          name: (element.getAttribute('aria-label') || element.textContent || '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 48),
        }));
    });
    expect(destructive, `acoes destrutivas no palco: ${JSON.stringify(destructive)}`).toEqual([]);
  });

  test('sem scroll horizontal da pagina', async ({ page }) => {
    await openStage(page);
    const widths = await page.evaluate(() => ({
      inner: window.innerWidth,
      html: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(
      Math.max(widths.html, widths.body),
      `conteudo ${Math.max(widths.html, widths.body)}px, viewport ${widths.inner}px`,
    ).toBeLessThanOrEqual(widths.inner + 1);
  });

  test('sem erro de console', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await openStage(page);
    await page.waitForTimeout(300);
    expect(errors, `erros de console:\n${errors.join('\n')}`).toEqual([]);
  });

  test('orientacao: area do palco >= 40%', async ({ page }) => {
    await openStage(page);
    const layout = await measureLayout(page);
    const stageShare = layout.stageHeight / layout.viewportHeight;
    expect(
      Math.round(stageShare * 1000) / 10,
      `${layout.orientation}: area do palco ${layout.stageHeight}px de ${layout.viewportHeight}px (${(stageShare * 100).toFixed(1)}%)`,
    ).toBeGreaterThanOrEqual(40);
  });

  test('controles do palco visiveis sem rolagem lateral', async ({ page }) => {
    await openStage(page);
    const layout = await measureLayout(page);
    expect(
      layout.outOfView,
      `${layout.orientation}: controles fora da tela: ${JSON.stringify(layout.outOfView)}`,
    ).toEqual([]);
  });

  test('evidencia: screenshot do palco', async ({ page }, testInfo) => {
    await openStage(page);
    await page.screenshot({
      path: `test-results/evidence/stage-${testInfo.project.name}.png`,
      fullPage: false,
    });
  });
});
