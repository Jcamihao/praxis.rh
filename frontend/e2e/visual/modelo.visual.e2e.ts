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
import { EMPRESA_PAINEL, MODELO_PAINEL } from './fixtures/empresas';

const tela = TELAS.find((item) => item.id === 'modelo')!;
const ocultarControles =
  '[aria-label="Controles de revisão"] { display: none !important; }';
const seletorCabecalhoApp = 'header.topo';
// A referência não dá id às linhas do modelo: o fim medido é a barra "Salvar modelo".
const seletorFimConteudo = 'button:has-text("Salvar modelo")';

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

test('mede o Modelo de documentos com os dados da referência Painel', async ({
  page,
}, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  await mockarApi(page, referencia.url);
  // A referência abre o modelo da primeira empresa (modEmp = 1): a mesma no app.
  await page.route((url) => url.pathname === `/api/empresas/${EMPRESA_PAINEL.id}/modelo`, (rota) =>
    rota.fulfill({ json: MODELO_PAINEL }),
  );
  await page.route((url) => url.pathname === `/api/empresas/${EMPRESA_PAINEL.id}`, (rota) =>
    rota.fulfill({ json: EMPRESA_PAINEL }),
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
  await expect(
    page.getByText('Documentos exigidos', { exact: false }).first(),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const raiz = page.locator('div[style*="width:390px"]').first();
  const topoRaiz = celular ? (await raiz.boundingBox())!.y : 0;
  const inicioRef = (await fimDaMoldura(page, 'header')) - topoRaiz;
  const fimRef = (await fimDaMoldura(page, seletorFimConteudo)) - topoRaiz;
  const ref = celular
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  await page.setViewportSize(viewport);
  await page.goto(`/empresas/${EMPRESA_PAINEL.id}/modelo`);
  await page.addStyleTag({
    content: 'nav.barra { display: none !important; }',
  });
  await expect(
    page
      .getByText('Documentos exigidos', { exact: false })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const inicioApp = await fimDaMoldura(page, seletorCabecalhoApp);
  const fimApp = await fimDaMoldura(page, seletorFimConteudo);
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: Math.round(inicioRef),
    b: inicioApp,
    altura: Math.round(Math.max(fimRef - inicioRef, fimApp - inicioApp)),
  });
  gravar(info.project.name, 'modelo-referencia', ref);
  gravar(info.project.name, 'modelo-app', app);
  gravar(info.project.name, 'modelo-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-modelo.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
