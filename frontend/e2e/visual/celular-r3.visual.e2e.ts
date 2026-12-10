import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { alturaDoPng, DATA_FIXA, fimDaMoldura, gravar, mockarApi, resumo, SAIDA } from './apoio';
import { comparar } from './comparacao';
import { iniciarReferencia, urlDaTela, type ServidorReferencia } from './referencia';
import { TELAS, type Tela } from './telas';

// Medição do CONTEÚDO no celular das telas da Rodada 3: o protótipo no modo "Celular" (390 px) contra o app.
// Só o conteúdo abaixo do topo (logo, lembretes e avatar) entra na comparação.
const TELA = (id: string): Tela => TELAS.find((t) => t.id === id) as Tela;
const CELULARES = [
  { nome: 'nova', tela: TELA('novaPessoa'), rota: '/app/pessoas/nova' },
  { nome: 'pessoa', tela: TELA('pessoa'), rota: '/app/pessoas/PES-LUCAS' },
  { nome: 'mes', tela: TELA('mes'), rota: '/app/ponto/VIN-0003', agora: new Date('2026-11-25T10:00:00-03:00') },
  { nome: 'novoPedido', tela: TELA('novoPedido'), rota: '/app/ausencias?novo=1' },
] as readonly { nome: string; tela: Tela; rota: string; agora?: Date }[];
const LARGURA = 390;
const OCULTA_CONTROLES = `[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }`;
const OCULTA_BARRA_INFERIOR = 'nav.barra { display: none !important; }';

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

for (const medida of CELULARES) {
  test(`mede conteúdo de ${medida.nome} no celular: protótipo Rodada 3 x app`, async ({ page }, info) => {
    test.skip(info.project.name !== 'celular', 'só o projeto celular');
    test.setTimeout(300_000);
    const projeto = info.project.name;
    mkdirSync(SAIDA, { recursive: true });
    await page.clock.setFixedTime(medida.agora ?? DATA_FIXA);
    await mockarApi(page, referencia.url);

    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.goto(urlDaTela(referencia.url, medida.tela));
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Celular', exact: true }).click();
    await page.addStyleTag({ content: OCULTA_CONTROLES });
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
    const corteRef = await caixa.evaluate((el) => Math.round((el.querySelector('header') as HTMLElement).getBoundingClientRect().bottom - el.getBoundingClientRect().top));
    const fimRef = await caixa.evaluate((el) => {
      const principal = el.querySelector('main') as HTMLElement;
      const filho = principal.lastElementChild as HTMLElement;
      return Math.round(filho.getBoundingClientRect().bottom - el.getBoundingClientRect().top);
    });
    const ref = await caixa.screenshot();

    await page.setViewportSize({ width: LARGURA, height: alturaDoPng(ref) + 200 });
    await page.goto(medida.rota);
    await page.addStyleTag({ content: OCULTA_BARRA_INFERIOR });
    await page.locator('header.topo').first().waitFor();
    await page.waitForTimeout(1000);
    const app = await page.screenshot({ fullPage: true });
    const corteApp = await fimDaMoldura(page, 'header.topo');
    const fimApp = await page.evaluate(() => {
      const ultimo = document.querySelector('main')?.lastElementChild;
      return ultimo ? Math.round(ultimo.getBoundingClientRect().bottom + window.scrollY) : 0;
    });
    const altura = Math.max(fimRef - corteRef, fimApp - corteApp);
    const c = await comparar(page, ref, app, { a: corteRef, b: corteApp, altura });
    gravar(projeto, `r3-${medida.nome}-referencia`, ref);
    gravar(projeto, `r3-${medida.nome}-app`, app);
    gravar(projeto, `r3-${medida.nome}-diff`, c.diffPng);
    writeFileSync(
      join(SAIDA, `medicao-${projeto}-r3-${medida.nome}.json`),
      JSON.stringify({ projeto, tela: medida.nome, data: new Date().toISOString(), cortes: { referencia: corteRef, app: corteApp }, alturas: { fimRef, fimApp }, conteudo: resumo(c) }, null, 2),
    );
    expect(c.pixels).toBeGreaterThan(0);
  });
}
