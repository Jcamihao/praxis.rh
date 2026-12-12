import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { fimDaMoldura, gravar, mockarApi, resumo, SAIDA } from './apoio';
import { comparar } from './comparacao';
import {
  iniciarReferencia,
  urlDaTela,
  type ServidorReferencia,
} from './referencia';
import { TELAS } from './telas';
import { ADMISSOES, INDICADORES_ADMISSOES } from './fixtures/admissoes';

const tela = TELAS.find((item) => item.id === 'admissoes')!;
const ocultarControles =
  '[aria-label="Controles de revisão"] { display: none !important; }';
const seletorCabecalhoApp = 'header.topo';

let referencia: ServidorReferencia;

// A caixa simulada da referência e o app usam superfícies distintas no Chromium.
// Desativa a rasterização LCD, que colore as bordas das letras conforme a superfície.
test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

test('mede a lista de Admissões com os dados do protótipo', async ({
  page,
}, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  await mockarApi(page, referencia.url);
  await page.route('**/api/admissoes/indicadores', (rota) =>
    rota.fulfill({ json: INDICADORES_ADMISSOES }),
  );
  await page.route('**/api/admissoes?*', (rota) =>
    rota.fulfill({ json: { itens: ADMISSOES, total: ADMISSOES.length } }),
  );

  if (celular)
    await page.setViewportSize({ width: 1440, height: viewport.height });
  await page.goto(urlDaTela(referencia.url, tela));
  if (celular) {
    await page.getByRole('button', { name: 'Celular', exact: true }).click();
    await page
      .locator('div[style*="width: 390px"]')
      .first()
      .evaluate((dispositivo) => {
        // Remove a caixa do aparelho e o recorte do scroll. Mantém o conteúdo no modo Celular a 390 px.
        dispositivo.setAttribute('style', 'width:390px;flex:none');
        const interior = dispositivo.firstElementChild as HTMLElement;
        interior.style.height = 'auto';
        interior.style.borderRadius = '0';
        interior.style.overflow = 'visible';
        interior.querySelector<HTMLElement>(
          ':scope > div[style*="height: 50px"]',
        )!.hidden = true;
        interior.querySelector<HTMLElement>(
          ':scope > div[style*="overflow-y"]',
        )!.style.overflow = 'visible';
        interior
          .querySelector<HTMLElement>(
            'nav:last-of-type[style*="position: absolute"]',
          )
          ?.setAttribute('hidden', '');
      });
  }
  await page.addStyleTag({
    content: ocultarControles + ' [hidden] { display: none !important; }',
  });
  await expect(page.getByText('Gustavo Ramos', { exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const raiz = page.locator('div[style*="width:390px"]').first();
  const topoRaiz = celular ? (await raiz.boundingBox())!.y : 0;
  const inicioRef = (await fimDaMoldura(page, 'header')) - topoRaiz;
  const fimRef =
    (await fimDaMoldura(page, 'nav[aria-label="Paginação"]')) - topoRaiz;
  const ref = celular
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  await page.setViewportSize(viewport);
  await page.goto('/admissoes');
  await page.addStyleTag({
    content: 'nav.barra { display: none !important; }',
  });
  await expect(
    page.getByText('Gustavo Ramos', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const inicioApp = await fimDaMoldura(page, seletorCabecalhoApp);
  const fimApp = await fimDaMoldura(page, 'nav[aria-label="Paginação"]');
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: Math.round(inicioRef),
    b: inicioApp,
    altura: Math.round(Math.max(fimRef - inicioRef, fimApp - inicioApp)),
  });
  gravar(info.project.name, 'admissoes-referencia', ref);
  gravar(info.project.name, 'admissoes-app', app);
  gravar(info.project.name, 'admissoes-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-admissoes.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
