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
} from './folha-apoio';
import { comparar } from './folha-comparacao';
import {
  iniciarReferencia,
  urlDaTela,
  type ServidorReferencia,
} from './referencia';
import { COMPETENCIA_ID, EMPRESA } from './fixtures/folha';
import { TELAS, type Tela } from './telas';

// Medição do CONTEÚDO (abaixo da moldura) das telas F1, F2 e F3 da Folha, desktop e celular: referência x app.
// O protótipo da Folha traz o próprio kit mobile (chip "Celular"): a moldura de celular dele vira página inteira aqui.
const TELA = (id: string): Tela => TELAS.find((t) => t.id === id) as Tela;
const CONSULTA = `empresaClienteId=${EMPRESA.id}&ano=2026`;
const BASE_COMPETENCIA = `/app/folha/competencias/${COMPETENCIA_ID}`;
// Faixas medidas em separado quando o protótipo mostra dados que o backend não entrega (ver docs/RELATORIO-FRONT-REFERENCIA.md):
// "antes" vai do fim da moldura até o título da seção-âncora; "depois" vai da seção-âncora até o fim.
const ANCORAS: Record<string, { topo: string; baixo: string }> = {
  'folha-f2': { topo: 'Consolidar', baixo: 'Calcular' },
};
const RECUO_ANCORA = 56;

async function topoDoTitulo(pagina: Page, titulo: string): Promise<number> {
  const alvo = pagina
    .locator('h2', { hasText: new RegExp(`^\\s*${titulo}`) })
    .first();
  return alvo.evaluate((el) =>
    Math.round(el.getBoundingClientRect().top + window.scrollY),
  );
}

const MEDIDAS = [
  {
    nome: 'folha-f1',
    tela: TELA('comp'),
    rota: '/app/folha',
    preparar: async () => undefined,
  },
  {
    nome: 'folha-f2',
    tela: TELA('fluxo'),
    rota: `${BASE_COMPETENCIA}?${CONSULTA}`,
    preparar: async () => undefined,
  },
  {
    nome: 'folha-f3',
    tela: TELA('linhas'),
    rota: `${BASE_COMPETENCIA}/linhas?${CONSULTA}`,
    preparar: async (pagina: Page) => {
      await pagina
        .getByRole('button', { name: /Joana Lima/ })
        .first()
        .click();
      await pagina.waitForTimeout(300);
    },
  },
] as const;

const OCULTA_CONTROLES = `[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }`;
const QUADRO = '[data-screen-label="Folha"]';

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

async function capturarReferencia(
  pagina: Page,
  tela: Tela,
  celular: boolean,
): Promise<Buffer> {
  await pagina.goto(urlDaTela(referencia.url, tela));
  await pagina.waitForTimeout(1500);
  if (celular) {
    await pagina.getByText('Celular', { exact: true }).first().click();
    await pagina.waitForTimeout(500);
  }
  await pagina.addStyleTag({ content: OCULTA_CONTROLES });
  if (!celular) {
    await pagina.waitForTimeout(1000);
    return pagina.screenshot({ fullPage: true });
  }
  await pagina.evaluate((seletor) => {
    const quadro = document.querySelector(seletor) as HTMLElement;
    quadro.style.cssText +=
      ';height:auto;overflow:visible;border-radius:0;box-shadow:none;width:390px';
    (quadro.firstElementChild as HTMLElement).style.overflowY = 'visible';
    const raiz = quadro.parentElement as HTMLElement;
    raiz.style.cssText += ';padding:0;background:#F4F4F2;width:390px';
  }, QUADRO);
  await pagina.waitForTimeout(500);
  return (await pagina.locator(QUADRO).screenshot()) as Buffer;
}

for (const medida of MEDIDAS) {
  test(`mede conteúdo de ${medida.nome}: referência x app`, async ({
    page,
  }, info) => {
    test.setTimeout(300_000);
    const projeto = info.project.name;
    const celular = projeto === 'celular';
    const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
    mkdirSync(SAIDA, { recursive: true });
    await page.clock.setFixedTime(DATA_FIXA);
    await mockarApi(page, referencia.url);

    const ref = await capturarReferencia(page, medida.tela, celular);
    const alturaRef = alturaDoPng(ref);
    const corteRef = await fimDaMoldura(
      page,
      celular ? `${QUADRO} header` : 'header',
    );
    const ancora = ANCORAS[medida.nome];
    const ancoraRef = ancora ? await topoDoTitulo(page, ancora.baixo) : 0;
    const topoRef = ancora ? await topoDoTitulo(page, ancora.topo) : 0;

    await page.setViewportSize({ width: viewport.width, height: alturaRef });
    await page.goto(medida.rota);
    await page.locator('header.topo').waitFor();
    await page.waitForTimeout(1500);
    await medida.preparar(page);
    const app = await page.screenshot({ fullPage: true });
    const corteApp = await fimDaMoldura(page, 'header.topo');
    const ancoraApp = ancora ? await topoDoTitulo(page, ancora.baixo) : 0;
    const topoApp = ancora ? await topoDoTitulo(page, ancora.topo) : 0;

    const c = await comparar(page, ref, app, { a: corteRef, b: corteApp });
    const faixas: Record<string, unknown> = {};
    if (ancora) {
      const antes = await comparar(page, ref, app, {
        a: corteRef,
        b: corteApp,
        altura: topoRef - RECUO_ANCORA - corteRef,
      });
      const depois = await comparar(page, ref, app, {
        a: ancoraRef - RECUO_ANCORA,
        b: ancoraApp - RECUO_ANCORA,
        altura:
          Math.min(alturaRef - ancoraRef, alturaDoPng(app) - ancoraApp) +
          RECUO_ANCORA,
      });
      faixas['topo'] = resumo(antes);
      faixas['baixo'] = resumo(depois);
      void topoApp;
      gravar(projeto, `${medida.nome}-diff-antes`, antes.diffPng);
      gravar(projeto, `${medida.nome}-diff-depois`, depois.diffPng);
    }
    gravar(projeto, `${medida.nome}-referencia`, ref);
    gravar(projeto, `${medida.nome}-app`, app);
    gravar(projeto, `${medida.nome}-diff`, c.diffPng);
    writeFileSync(
      join(SAIDA, `medicao-${projeto}-${medida.nome}.json`),
      JSON.stringify(
        {
          projeto,
          tela: medida.nome,
          data: new Date().toISOString(),
          cortes: { referencia: corteRef, app: corteApp },
          conteudo: resumo(c),
          faixas,
        },
        null,
        2,
      ),
    );
    expect(c.pixels).toBeGreaterThan(0);
  });
}
