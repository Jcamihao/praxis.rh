import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  alturaDoPng,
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
import { VINCULO_MES } from './fixtures/ponto-telas';

// Banco de horas é aba da tela da pessoa (decisão da própria referência: "Jornada, banco
// de horas e mês são abas da mesma tela /ponto/:vinculoId"): medir ?tela=banco contra o
// app em /ponto/:vinculoId/banco. O corte vai do fim do topo da moldura até o fim do
// botão "Lançar ajuste" (+24 px), que existe igual dos dois lados.
// Relógio fixo em 03/12/2026 (TODAY do protótipo): assim o Dia pré-preenchido do novo
// ajuste bate com o do casco. Conhecidos: a legenda da estatística sai "em dezembro" no
// app contra "em novembro" do protótipo (o casco congela o mês em novembro enquanto o
// dia é 03/12; o app segue o relógio nos dois) e a linha "Lançado por …" do ajuste, que
// o contrato não devolve (o backend não expõe quem lançou).
const tela = TELAS.find((item) => item.id === 'banco')!;
const NOME = 'banco';
const ANCORA = 'Lançar ajuste';
const SOB_ANCORA = 24;
const OCULTA_CONTROLES = `[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }`;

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

async function fimDaAncora(pagina: Page): Promise<number> {
  const caixa = await pagina
    .locator(`button:has-text("${ANCORA}")`)
    .first()
    .boundingBox();
  if (!caixa) throw new Error(`âncora não encontrada: ${ANCORA}`);
  return Math.round(caixa.y + caixa.height) + SOB_ANCORA;
}

for (const projeto of ['desktop', 'celular'] as const) {
  test(`mede ${NOME} (${projeto}): referência x app`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== projeto);
    test.setTimeout(300_000);
    mkdirSync(SAIDA, { recursive: true });
    const viewport = page.viewportSize()!;
    await page.clock.setFixedTime(DATA_FIXA);
    await mockarApi(page, referencia.url);

    // Lado da referência (o celular usa a caixa de 390 px do próprio protótipo).
    if (projeto === 'celular') {
      await page.setViewportSize({ width: 1440, height: 1400 });
    }
    await page.goto(urlDaTela(referencia.url, tela));
    if (projeto === 'celular') {
      await page.waitForTimeout(1500);
      await page.getByRole('button', { name: 'Celular', exact: true }).click();
      await page.waitForTimeout(800);
      const caixa = page.locator('div[style*="width: 390px"]').first();
      await caixa.evaluate((el) => {
        const raiz = el as HTMLElement;
        raiz.style.height = 'auto';
        raiz.style.overflow = 'visible';
        raiz.style.borderRadius = '0';
        raiz.style.boxShadow = 'none';
        const rolavel = raiz.firstElementChild as HTMLElement;
        rolavel.style.height = 'auto';
        rolavel.style.overflow = 'visible';
        rolavel.style.paddingBottom = '0';
      });
    } else {
      await page.waitForTimeout(2500);
    }
    await page.addStyleTag({ content: OCULTA_CONTROLES });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const caixaRef = page.locator('div[style*="width: 390px"]').first();
    const topoRaiz =
      projeto === 'celular' ? (await caixaRef.boundingBox())!.y : 0;
    const inicioRef =
      (projeto === 'celular'
        ? await caixaRef.evaluate((el) =>
            Math.round(
              (
                el.querySelector('header') as HTMLElement
              ).getBoundingClientRect().bottom,
            ),
          )
        : await fimDaMoldura(page, 'header')) - topoRaiz;
    const fimRef =
      projeto === 'celular'
        ? await caixaRef.evaluate(
            (el) =>
              Math.round(
                (
                  (el.querySelector('main') as HTMLElement)
                    .lastElementChild as HTMLElement
                ).getBoundingClientRect().bottom -
                  el.getBoundingClientRect().top,
              ) + 24,
          )
        : await fimDaAncora(page);
    const ref =
      projeto === 'celular'
        ? await caixaRef.screenshot()
        : await page.screenshot({ fullPage: true });

    // Lado do app.
    await page.setViewportSize(
      projeto === 'celular'
        ? { width: viewport.width, height: alturaDoPng(ref) + 200 }
        : viewport,
    );
    await page.goto(`/app/ponto/${VINCULO_MES}/banco`);
    await page.addStyleTag({
      content: 'nav.barra { display: none !important; }',
    });
    await page.locator('header.topo').first().waitFor();
    await page.locator('prax-aba-banco').waitFor();
    await expect(page.getByRole('button', { name: ANCORA })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const inicioApp = await fimDaMoldura(page, 'header.topo');
    const fimApp = await fimDaAncora(page);
    const app = await page.screenshot({ fullPage: true });

    const resultado = await comparar(page, ref, app, {
      a: Math.round(inicioRef),
      b: inicioApp,
      altura: Math.round(
        projeto === 'celular'
          ? fimApp - inicioApp
          : Math.max(fimRef - inicioRef, fimApp - inicioApp),
      ),
    });
    gravar(projeto, `${NOME}-referencia`, ref);
    gravar(projeto, `${NOME}-app`, app);
    gravar(projeto, `${NOME}-diff`, resultado.diffPng);
    writeFileSync(
      join(SAIDA, `medicao-${projeto}-${NOME}.json`),
      JSON.stringify(
        { projeto, tela: NOME, conteudo: resumo(resultado) },
        null,
        2,
      ),
    );
    if (projeto === 'desktop') expect(resultado.percentual).toBeLessThan(2);
    else expect(resultado.pixels).toBeGreaterThan(0);
  });
}
