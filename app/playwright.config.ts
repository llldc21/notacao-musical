import { defineConfig } from '@playwright/test';

/**
 * Harness mobile do modo palco.
 * Cada projeto e um viewport real de celular, em retrato ou paisagem.
 * Roda contra o servidor de desenvolvimento do Vite.
 */

const VIEWPORTS = [
  { name: '360x640', width: 360, height: 640 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
  { name: '844x390', width: 844, height: 390 },
  { name: '932x430', width: 932, height: 430 },
] as const;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'http://localhost:5199',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  },
  projects: VIEWPORTS.map(({ name, width, height }) => ({
    name,
    use: { viewport: { width, height } },
  })),
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort --bypass-lock',
    url: 'http://localhost:5199',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
