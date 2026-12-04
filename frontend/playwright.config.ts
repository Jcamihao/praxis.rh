import { defineConfig } from '@playwright/test';

// e2e contra o build de produção servido por e2e/servidor.mjs (sem ng serve). Um worker, sem
// paralelismo: o backend e o banco são descartáveis e compartilhados pela rodada.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3200/app/',
    trace: 'retain-on-failure',
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
