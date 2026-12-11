import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  DATA_FIXA,
  fimDaMoldura,
  gravar,
  mockarApi,
  resumo,
  SAIDA,
} from './apoio';
import { comparar } from './comparacao';
import {
  iniciarReferencia,
  urlDaTela,
  type ServidorReferencia,
} from './referencia';
import { TELAS } from './telas';
import { INICIO_ADMISSOES } from './fixtures/visao-geral-adm';

// Visão geral de Admissões (Início): protótipo "Rodada 2" (?tela=inicio) x /app/admissoes/inicio.
const tela = TELAS.find((item) => item.id === 'inicioAdm')!;
const OCULTA_CONTROLES =
  '[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }';
const OCULTA_BARRA_INFERIOR = 'nav.barra { display: none !important; }';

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

/** Y do fim do conteúdo: a base do <main> sem o enchimento de baixo (diferente nas duas faces). */
function fimDoConteudo(pagina: Page, dentro?: string): Promise<number> {
  return pagina.evaluate((seletor) => {
    const raiz = seletor
      ? (document.querySelector(seletor) as HTMLElement)
      : document.documentElement;
    const principal = (
      seletor ? raiz.querySelector('main') : document.querySelector('main')
    ) as HTMLElement;
    const caixa = principal.getBoundingClientRect();
    const origem = seletor ? raiz.getBoundingClientRect().top : 0;
    return Math.round(
      caixa.bottom -
        origem -
        parseFloat(getComputedStyle(principal).paddingBottom),
    );
  }, dentro ?? null);
}

test('mede a Visão geral de Admissões com os dados do protótipo', async ({
  page,
}, info) => {
  const celular = info.project.name === 'celular';
  await page.clock.setFixedTime(DATA_FIXA);
  await mockarApi(page, referencia.url);
  await page.route((url) => url.pathname === '/admissoes/inicio', (rota) =>
    rota.fulfill({ json: INICIO_ADMISSOES }),
  );

  // Referência (desktop 1440; no celular, o próprio protótipo no modo Celular).
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto(urlDaTela(referencia.url, tela));
  let caixaReferencia: string | undefined;
  if (celular) {
    await page.getByRole('button', { name: 'Celular', exact: true }).click();
    await page.waitForTimeout(800);
    await page.addStyleTag({ content: OCULTA_CONTROLES });
    await page
      .locator('div[style*="width: 390px"]')
      .first()
      .evaluate((dispositivo) => {
        // Remove a caixa do aparelho e o recorte do scroll: fica o conteúdo do modo Celular a 390 px.
        dispositivo.setAttribute('style', 'width:390px;flex:none');
        const interior = dispositivo.firstElementChild as HTMLElement;
        interior.style.height = 'auto';
        interior.style.borderRadius = '0';
        interior.style.overflow = 'visible';
        const rolagem = interior.querySelector<HTMLElement>(
          ':scope > div[style*="overflow-y"]',
        )!;
        rolagem.style.overflow = 'visible';
        const barra = [...rolagem.children].find(
          (filho) => (filho as HTMLElement).style?.height === '48px',
        );
        barra?.setAttribute('hidden', '');
        rolagem
          .querySelector('nav:last-of-type[style*="position: absolute"]')
          ?.setAttribute('hidden', '');
      });
    await page.addStyleTag({ content: '[hidden] { display: none !important; }' });
    caixaReferencia = 'div[style*="width:390px"]';
  } else {
    await page.addStyleTag({ content: OCULTA_CONTROLES });
  }
  await expect(
    page.getByText('Beatriz Lopes', { exact: true }).first(),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(() => window.scrollTo(0, 0));
  const caixa = page.locator(caixaReferencia ?? 'html');
  const corteRef = await (celular
    ? page.evaluate((seletor) => {
        const raiz = document.querySelector(seletor) as HTMLElement;
        return Math.round(
          (raiz.querySelector('header') as HTMLElement).getBoundingClientRect()
            .bottom - raiz.getBoundingClientRect().top,
        );
      }, caixaReferencia!)
    : fimDaMoldura(page, 'header'));
  const fimRef = await fimDoConteudo(page, caixaReferencia);
  const ref = celular
    ? await caixa.screenshot()
    : await page.screenshot({ fullPage: true });

  // App na mesma janela de medição.
  const alturaJanela = Math.max(900, fimRef - corteRef + 400);
  await page.setViewportSize(
    celular
      ? { width: 390, height: alturaJanela }
      : { width: 1440, height: alturaJanela },
  );
  await page.goto('/app/admissoes/inicio');
  await page.addStyleTag({ content: OCULTA_BARRA_INFERIOR });
  await expect(
    page.getByText('Beatriz Lopes', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(() => window.scrollTo(0, 0));
  const corteApp = await fimDaMoldura(page, 'header.topo');
  const fimApp = await fimDoConteudo(page);
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: Math.round(corteRef),
    b: corteApp,
    altura: Math.round(Math.max(fimRef - corteRef, fimApp - corteApp)),
  });
  gravar(info.project.name, 'visao-geral-adm-referencia', ref);
  gravar(info.project.name, 'visao-geral-adm-app', app);
  gravar(info.project.name, 'visao-geral-adm-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-visao-geral-adm.json`),
    JSON.stringify(
      {
        projeto: info.project.name,
        tela: 'inicioAdm',
        conteudo: resumo(resultado),
      },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
