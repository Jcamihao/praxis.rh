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
import { LEMBRETES_ABERTOS, LEMBRETES_CONCLUIDOS } from './fixtures/lembretes';

// Lembretes ("praxis.rh Rodada 3.dc.html", tela=lembretes): as quatro seções do dia,
// do fim do topo preto ao fim do grupo 04 (Concluídos, recolhido).

const tela = TELAS.find((item) => item.id === 'lembretes')!;
// A faixa flutuante de controles da Rodada 3 não tem rótulo: é a pílula preta fixa.
const ocultarControles =
  '[aria-label="Controles de revisão"], div[style*="position:fixed"][style*="z-index:100"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }';
const seletorCabecalhoApp = 'header.topo';
const textoDaLista = 'Exportar o CSV da Beatriz Lopes';
const LARGURA_CELULAR = 390;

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

/** Y absoluto do fim do conteúdo: último filho do `main` (no app, a própria tela). */
function fimDoConteudo(pagina: Page): Promise<number> {
  return pagina.evaluate(() => {
    const ultimo = document.querySelector('main')?.lastElementChild;
    return ultimo
      ? Math.round(ultimo.getBoundingClientRect().bottom + window.scrollY)
      : 0;
  });
}

test('mede a tela Lembretes com os dados do protótipo', async ({
  page,
}, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  // O app agrupa pelo "hoje" do relógio; a referência tem 3 de dezembro fixo.
  await page.clock.setFixedTime(DATA_FIXA);
  await mockarApi(page, referencia.url);
  await page.route('**/lembretes?*', (rota) => {
    const situacao = new URL(rota.request().url()).searchParams.get('situacao');
    const itens =
      situacao === 'CONCLUIDOS' ? LEMBRETES_CONCLUIDOS : LEMBRETES_ABERTOS;
    return rota.fulfill({ json: { itens } });
  });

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
        const caixa = dispositivo as HTMLElement;
        caixa.setAttribute('style', 'width:390px;flex:none;background:#F4F4F2');
        const rolavel = caixa.firstElementChild as HTMLElement;
        rolavel.style.height = 'auto';
        rolavel.style.overflow = 'visible';
        rolavel.style.paddingBottom = '0';
        caixa
          .querySelector('nav[style*="position:absolute"]')
          ?.setAttribute('hidden', '');
      });
    await page.addStyleTag({
      content:
        ocultarControles +
        ' [hidden] { display: none !important; } nav { display: none !important; }',
    });
  } else {
    await page.addStyleTag({ content: ocultarControles });
  }
  await expect(page.getByText(textoDaLista, { exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  const raiz = celular
    ? page.locator('div[style*="width:390px"]').first()
    : null;
  const topoRaiz = raiz ? (await raiz.boundingBox())!.y : 0;
  const inicioRef = (await fimDaMoldura(page, 'header')) - topoRaiz;
  const fimRef = (await fimDoConteudo(page)) - topoRaiz;
  const ref = raiz
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  if (raiz)
    await page.setViewportSize({
      width: LARGURA_CELULAR,
      height: alturaDoPng(ref) + 200,
    });
  else await page.setViewportSize(viewport);
  await page.goto('/app/lembretes');
  await page.addStyleTag({
    content: 'nav.barra { display: none !important; }',
  });
  await expect(
    page.getByText(textoDaLista, { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const inicioApp = await fimDaMoldura(page, seletorCabecalhoApp);
  const fimApp = await fimDoConteudo(page);
  const app = await page.screenshot({ fullPage: true });

  const resultado = await comparar(page, ref, app, {
    a: Math.round(inicioRef),
    b: inicioApp,
    altura: Math.round(Math.max(fimRef - inicioRef, fimApp - inicioApp)),
  });
  mkdirSync(SAIDA, { recursive: true });
  gravar(info.project.name, 'lembretes-referencia', ref);
  gravar(info.project.name, 'lembretes-app', app);
  gravar(info.project.name, 'lembretes-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-lembretes.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
