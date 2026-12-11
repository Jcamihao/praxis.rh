import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { alturaDoPng, DATA_FIXA, fimDaMoldura, gravar, mockarApi, resumo, SAIDA } from './apoio';
import { comparar } from './comparacao';
import { iniciarReferencia, type ServidorReferencia } from './referencia';

// Medição do CONTEÚDO de cada tela no celular: o app contra o kit "praxis.rh Mobile.dc.html".
// O kit mostra quatro celulares lado a lado, cada um com moldura de aparelho (10 px) e barra de status:
// só o conteúdo rolável de cada celular (abaixo do topo com logo e sino) entra na comparação.
const KIT = 'praxis.rh Mobile.dc.html';
const CELULARES = [
  { nome: 'inicio', rotulo: 'Início', rota: '/app/' },
  { nome: 'pessoas', rotulo: 'Pessoas', rota: '/app/pessoas' },
  { nome: 'ponto', rotulo: 'Ponto', rota: '/app/ponto' },
  { nome: 'ausencias', rotulo: 'Ausências', rota: '/app/ausencias' },
] as const;
// Tela do aparelho: 390 px menos 10 px de moldura de cada lado.
const LARGURA_TELA = 370;
const OCULTA_CONTROLES = `[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }`;
const OCULTA_BARRA_INFERIOR = 'nav.barra { display: none !important; }';

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

/** Conteúdo rolável do celular do kit (achado pelo rótulo acima do aparelho), sem o limite de altura; devolve o PNG e o corte do topo. */
async function capturaCelularDaReferencia(pagina: Page, rotulo: string): Promise<{ png: Buffer; corte: number }> {
  await pagina.setViewportSize({ width: 2000, height: 1400 });
  await pagina.goto(`${referencia.url}/${encodeURI(KIT)}`);
  await pagina.addStyleTag({ content: OCULTA_CONTROLES });
  await pagina.waitForTimeout(2500);
  const rolavel = pagina
    .locator('div:has(> span)')
    .filter({ has: pagina.locator('> span', { hasText: new RegExp('^' + rotulo + '$') }) })
    .locator('> div[style*="width: 390px"]')
    .locator('> div > div');
  await rolavel.evaluate((el) => {
    let atual: HTMLElement | null = el as HTMLElement;
    while (atual && atual.style.width !== '390px') {
      atual.style.height = 'auto';
      atual.style.overflow = 'visible';
      atual = atual.parentElement;
    }
    if (atual) atual.style.height = 'auto';
  });
  const corte = await rolavel.evaluate((el) => {
    const topo = el.children[0].children[1].getBoundingClientRect();
    return Math.round(topo.bottom - el.getBoundingClientRect().top);
  });
  return { png: await rolavel.screenshot(), corte };
}

for (const medida of CELULARES) {
  test(`mede conteúdo de ${medida.nome} no celular: kit Mobile x app`, async ({ page }, info) => {
    test.skip(info.project.name !== 'celular', 'só o projeto celular usa o kit Mobile');
    test.setTimeout(300_000);
    const projeto = info.project.name;
    mkdirSync(SAIDA, { recursive: true });
    await page.clock.setFixedTime(DATA_FIXA);
    await mockarApi(page, referencia.url);

    const ref = await capturaCelularDaReferencia(page, medida.rotulo);
    await page.setViewportSize({ width: LARGURA_TELA, height: alturaDoPng(ref.png) + ref.corte });
    await page.goto(medida.rota);
    await page.addStyleTag({ content: OCULTA_BARRA_INFERIOR });
    await page.locator('header.topo').first().waitFor();
    await page.waitForTimeout(1000);
    const app = await page.screenshot({ fullPage: true });
    const corteApp = await fimDaMoldura(page, 'header.topo');

    // O vão sob o conteúdo (espaço da barra inferior) é da moldura: só o conteúdo entra na conta.
    const fimDoConteudo = await page.evaluate(() => {
      const ultimo = document.querySelector('main')?.lastElementChild;
      return ultimo ? Math.round(ultimo.getBoundingClientRect().bottom + window.scrollY) : 0;
    });
    const altura = Math.min(alturaDoPng(ref.png) - ref.corte, fimDoConteudo - corteApp);
    const c = await comparar(page, ref.png, app, { a: ref.corte, b: corteApp, altura });
    gravar(projeto, `${medida.nome}-referencia`, ref.png);
    gravar(projeto, `${medida.nome}-app`, app);
    gravar(projeto, `${medida.nome}-diff`, c.diffPng);
    writeFileSync(
      join(SAIDA, `medicao-${projeto}-${medida.nome}.json`),
      JSON.stringify({ projeto, tela: medida.nome, data: new Date().toISOString(), cortes: { referencia: ref.corte, app: corteApp }, conteudo: resumo(c) }, null, 2),
    );
    expect(c.pixels).toBeGreaterThan(0);
  });
}
