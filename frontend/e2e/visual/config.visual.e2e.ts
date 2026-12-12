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
import {
  CONFIGURACAO_LEMBRETES,
  LEMBRETES_ENVIADOS,
  PERFIL_CONTABIL_BASE,
} from './fixtures/configuracao';

const tela = TELAS.find((item) => item.id === 'config')!;
const ocultarControles =
  '[aria-label="Controles de revisão"] { display: none !important; }';
const seletorCabecalhoApp = 'header.topo';
const seletorSalvar = 'button:has-text("Salvar")';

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

test('mede Configurações com os dados do protótipo', async ({ page }, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  await mockarApi(page, referencia.url);
  // O hero da referência diz "Contabil Base" (com espaço); o mock padrão escreve "Contabilbase".
  await page.route('**/api/auth/eu', (rota) =>
    rota.fulfill({ json: PERFIL_CONTABIL_BASE }),
  );
  await page.route('**/api/configuracao-lembretes', (rota) =>
    rota.fulfill({ json: CONFIGURACAO_LEMBRETES }),
  );
  await page.route('**/api/lembretes-enviados*', (rota) =>
    rota.fulfill({ json: LEMBRETES_ENVIADOS }),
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
        const rolagem = interior.querySelector<HTMLElement>(
          ':scope > div[style*="overflow-y"]',
        )!;
        rolagem.style.overflow = 'visible';
        // A barra de status simulada (9:41) não entra na comparação.
        const barra = [...rolagem.children].find(
          (filho) => (filho as HTMLElement).style?.height === '48px',
        );
        barra?.setAttribute('hidden', '');
        rolagem
          .querySelector('nav:last-of-type[style*="position: absolute"]')
          ?.setAttribute('hidden', '');
      });
  }
  await page.addStyleTag({
    content: ocultarControles + ' [hidden] { display: none !important; }',
  });
  await expect(
    page.getByText('Lembretes ligados', { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const raiz = page.locator('div[style*="width:390px"]').first();
  const topoRaiz = celular ? (await raiz.boundingBox())!.y : 0;
  const inicioRef = (await fimDaMoldura(page, 'header')) - topoRaiz;
  const fimRef = (await fimDaMoldura(page, seletorSalvar)) - topoRaiz;
  const ref = celular
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  await page.setViewportSize(viewport);
  await page.goto('/configuracoes');
  await page.addStyleTag({
    content: 'nav.barra { display: none !important; }',
  });
  await expect(
    page
      .getByText('Lembretes ligados', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const inicioApp = await fimDaMoldura(page, seletorCabecalhoApp);
  const fimApp = await fimDaMoldura(page, seletorSalvar);
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: Math.round(inicioRef),
    b: inicioApp,
    altura: Math.round(Math.max(fimRef - inicioRef, fimApp - inicioApp)),
  });
  gravar(info.project.name, 'configuracoes-referencia', ref);
  gravar(info.project.name, 'configuracoes-app', app);
  gravar(info.project.name, 'configuracoes-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-configuracoes.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
