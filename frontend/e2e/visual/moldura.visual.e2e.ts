import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { iniciarReferencia, type ServidorReferencia } from './referencia';

// Moldura (P0b): foco do teclado e barra inferior do celular, medidos no app e no kit Mobile.
const SAIDA = join(__dirname, 'saida');
const KIT_MOBILE = 'praxis.rh Mobile.dc.html';
const PERFIL = {
  id: 'ref-admin',
  nome: 'Marina Santos',
  email: 'marina@contabilbase.com.br',
  papel: 'ADMIN',
  escritorio: { id: 'ref', nome: 'Contabilbase' },
  modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'FOLHA'],
};
const ROTULOS_DA_BARRA = ['Início', 'Pessoas', 'Ponto', 'Ausências'];

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

async function abrirApp(pagina: Page): Promise<void> {
  await pagina.route('**/auth/eu', (rota) => rota.fulfill({ json: PERFIL }));
  await pagina.route(/\/(inicio|pessoas|admissoes|ponto|ausencias|lembretes|empresas|folha)(\/|$|\?)/, (rota) =>
    rota.request().url().includes('/app/') ? rota.continue() : rota.fulfill({ status: 500, json: {} }),
  );
  await pagina.goto('/app/');
  await pagina.locator('header.topo').waitFor();
  await pagina.waitForTimeout(500);
}

const anel = (pagina: Page, seletor: string) =>
  pagina.locator(seletor).first().evaluate((el) => {
    const css = getComputedStyle(el);
    return { cor: css.outlineColor, largura: css.outlineWidth, folga: css.outlineOffset, sombra: css.boxShadow };
  });

test('foco do teclado: branco no topo preto, preto no painel claro, 3 px', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await abrirApp(page);
  await page.keyboard.press('Tab');
  const noTopo = await anel(page, '.logo:focus-visible');
  await page.locator('.pill .grupo button').first().focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  const noPainel = await anel(page, '.pill .painel a:focus-visible');
  mkdirSync(SAIDA, { recursive: true });
  writeFileSync(join(SAIDA, 'foco-desktop.json'), JSON.stringify({ noTopo, noPainel }, null, 2));
  expect(noTopo).toEqual({ cor: 'rgb(255, 255, 255)', largura: '3px', folga: '2px', sombra: 'none' });
  expect(noPainel).toEqual({ cor: 'rgb(11, 11, 12)', largura: '3px', folga: '2px', sombra: 'none' });
});

const medirBarra = (pagina: Page, seletorBarra: string, seletorItem: string) =>
  pagina.locator(seletorBarra).first().evaluate(
    (barra, seletor) => {
      const css = getComputedStyle(barra);
      const retangulo = barra.getBoundingClientRect();
      const itens = [...barra.querySelectorAll(seletor)].map((item) => {
        const caixa = item.getBoundingClientRect();
        const icone = item.querySelector('svg')?.getBoundingClientRect();
        const itemCss = getComputedStyle(item);
        return {
          rotulo: item.textContent?.trim(),
          altura: Math.round(caixa.height),
          icone: icone ? Math.round(icone.width) : null,
          fonte: itemCss.fontSize,
          peso: itemCss.fontWeight,
        };
      });
      return {
        altura: Math.round(retangulo.height),
        topoDaBarra: Math.round(retangulo.top),
        padding: css.padding,
        borda: css.borderTopColor + ' ' + css.borderTopWidth,
        itens,
      };
    },
    seletorItem,
  );

test('barra do celular: abas, ordem e medidas contra o kit Mobile', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular');
  await abrirApp(page);
  const app = await medirBarra(page, 'nav.barra', 'a');
  await page.goto(`${referencia.url}/${encodeURI(KIT_MOBILE)}`);
  await page.waitForTimeout(2500);
  const kit = await medirBarra(page, 'nav[style*="grid-template-columns:repeat(4,1fr)"], nav[style*="grid-template-columns: repeat(4, 1fr)"]', 'button');
  mkdirSync(SAIDA, { recursive: true });
  writeFileSync(join(SAIDA, 'barra-celular.json'), JSON.stringify({ app, kit }, null, 2));
  expect(app.itens.map((i) => i.rotulo)).toEqual(ROTULOS_DA_BARRA);
  expect(app.padding).toMatch(/^8px 8px 2[6-9]px|^8px 8px 3\d px/);
  expect(app.itens.every((i) => i.altura >= 48 && i.fonte === '11px' && i.peso === '700')).toBe(true);
  expect(app.itens.every((i) => i.icone === 22)).toBe(true);
});
