import { defineConfig } from '@playwright/test';

const LARGURAS = [
  { nome: 'l390', largura: 390, altura: 844 },
  { nome: 'l768', largura: 768, altura: 1024 },
  { nome: 'l1440', largura: 1440, altura: 900 },
];

export default defineConfig({
  testDir: 'e2e/visual',
  testMatch: '**/*.visual.e2e.ts',
  outputDir: 'test-results/playwright',
  globalSetup: './e2e/visual/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    colorScheme: 'light',
  },
  projects: LARGURAS.map(({ nome, largura, altura }) => ({
    name: nome,
    use: { viewport: { width: largura, height: altura } },
  })),
});
