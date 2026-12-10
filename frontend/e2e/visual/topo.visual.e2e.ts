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
  capturaReferencia,
  iniciarReferencia,
  type ServidorReferencia,
} from './referencia';
import { TELAS, type Tela } from './telas';

// Medição do CONTEÚDO (abaixo da moldura) de Início e Pessoas no desktop: referência x app.
// O celular tem teste próprio (celular.visual.e2e.ts), contra o kit "praxis.rh Mobile.dc.html".
const TELA = (id: string): Tela => TELAS.find((t) => t.id === id) as Tela;
const TELAS_MEDIDAS = [
  { nome: 'inicio', tela: TELA('inicio'), rota: '/app/' },
  { nome: 'pessoas', tela: TELA('pessoas'), rota: '/app/pessoas' },
  { nome: 'nova', tela: TELA('novaPessoa'), rota: '/app/pessoas/nova' },
  { nome: 'pessoa', tela: TELA('pessoa'), rota: '/app/pessoas/PES-LUCAS' },
  {
    nome: 'pessoa-vinculos',
    tela: TELA('pessoa'),
    rota: '/app/pessoas/PES-LUCAS',
    aba: /^Vínculos/,
  },
  {
    nome: 'ponto',
    tela: TELA('ponto'),
    rota: '/app/ponto',
    agora: new Date('2026-12-03T15:20:00-03:00'),
  },
  {
    nome: 'mes',
    tela: TELA('mes'),
    rota: '/app/ponto/VIN-0003',
    agora: new Date('2026-11-25T10:00:00-03:00'),
  },
  { nome: 'ausencias', tela: TELA('ausencias'), rota: '/app/ausencias' },
  {
    nome: 'pessoa-admissoes',
    tela: TELA('pessoa'),
    rota: '/app/pessoas/PES-LUCAS',
    aba: /^Admissões ligadas/,
  },
] as readonly {
  nome: string;
  tela: Tela;
  rota: string;
  aba?: RegExp;
  agora?: Date;
}[];

/** Abre a aba (nas duas telas) antes de medir. */
const abrirAba =
  (aba?: RegExp) =>
  async (pagina: Page): Promise<void> => {
    if (aba) await pagina.getByRole('tab', { name: aba }).click();
  };

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

for (const medida of TELAS_MEDIDAS) {
  test(`mede conteúdo de ${medida.nome}: referência x app`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop',
      'o celular é medido contra o kit Mobile',
    );
    test.setTimeout(300_000);
    const projeto = info.project.name;
    const largura = page.viewportSize()?.width ?? 1440;
    mkdirSync(SAIDA, { recursive: true });
    await page.clock.setFixedTime(medida.agora ?? DATA_FIXA);
    await mockarApi(page, referencia.url);

    const ref = await capturaReferencia(
      page,
      referencia.url,
      medida.tela,
      abrirAba(medida.aba),
    );
    const alturaRef = alturaDoPng(ref);
    const corteRef = await fimDaMoldura(page, 'header');

    // O app tem scroll interno: a altura do viewport vai à altura da referência para a página inteira caber.
    await page.setViewportSize({ width: largura, height: alturaRef });
    await page.goto(medida.rota);
    await page.locator('header.topo').waitFor();
    await page.waitForTimeout(1000);
    await abrirAba(medida.aba)(page);
    await page.waitForTimeout(500);
    const app = await page.screenshot({ fullPage: true });
    const corteApp = await fimDaMoldura(page, 'header.topo');

    const c = await comparar(page, ref, app, { a: corteRef, b: corteApp });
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
        },
        null,
        2,
      ),
    );
    expect(c.pixels).toBeGreaterThan(0);
  });
}
