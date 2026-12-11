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

const tela = TELAS.find((item) => item.id === 'semAcesso')!;
const ocultarControles =
  '[aria-label="Controles de revisão"] { display: none !important; }';
const seletorCabecalhoApp = 'header.topo';
// O botão "Voltar ao Início" e o padding de baixo do hero delimitam a comparação.
const seletorVoltarRef = 'button:has-text("Voltar ao Início")';
const seletorVoltarApp = 'a.inicio';
const PAD_HERO_INFERIOR = { desktop: 48, celular: 30 };

let referencia: ServidorReferencia;

test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

async function fimDoHero(
  page: import('@playwright/test').Page,
  seletor: string,
  padBaixo: number,
): Promise<number> {
  const caixa = await page.locator(seletor).first().boundingBox();
  if (!caixa) throw new Error(`botão do hero não encontrado: ${seletor}`);
  return caixa.y + caixa.height + padBaixo;
}

test('mede a tela Sem acesso (403) contra o hero bloq', async ({
  page,
}, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  const padBaixo = celular
    ? PAD_HERO_INFERIOR.celular
    : PAD_HERO_INFERIOR.desktop;
  await mockarApi(page, referencia.url);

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
    page.getByText('Este módulo não está no seu plano.', { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const raiz = page.locator('div[style*="width:390px"]').first();
  const topoRaiz = celular ? (await raiz.boundingBox())!.y : 0;
  const inicioRef = (await fimDaMoldura(page, 'header')) - topoRaiz;
  const fimRef = (await fimDoHero(page, seletorVoltarRef, padBaixo)) - topoRaiz;
  const ref = celular
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  await page.setViewportSize(viewport);
  await page.goto('/app/sem-acesso');
  await page.addStyleTag({
    content: 'nav.barra { display: none !important; }',
  });
  await expect(
    page
      .getByText('Este módulo não está no seu plano.', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const inicioApp = await fimDaMoldura(page, seletorCabecalhoApp);
  const fimApp = await fimDoHero(page, seletorVoltarApp, padBaixo);
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: Math.round(inicioRef),
    b: inicioApp,
    altura: Math.round(Math.max(fimRef - inicioRef, fimApp - inicioApp)),
  });
  gravar(info.project.name, 'sem-acesso-referencia', ref);
  gravar(info.project.name, 'sem-acesso-app', app);
  gravar(info.project.name, 'sem-acesso-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-sem-acesso.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
