import { test, type Page } from '@playwright/test';
import { dimensoesPng } from './captura';
import { avaliar, salvarPng } from './medicao';
import { abrir, baseDe } from './estabilizar';

type Estado = {
  nome: string;
  rota: string;
  soLargura?: number;
  soViewport?: boolean;
  preparar: (pagina: Page) => Promise<void>;
};

const ESTADOS: Estado[] = [
  {
    nome: 'menu-aberto',
    rota: '/',
    soLargura: 390,
    preparar: async (p) => {
      await p.click('.nav-toggle');
      await p.waitForSelector('#menu-celular:not([hidden])');
    },
  },
  {
    nome: 'pergunta-aberta',
    rota: '/',
    preparar: async (p) => {
      await p.click('.faq details:first-child summary');
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    nome: 'foco-teclado-botao',
    rota: '/',
    soViewport: true,
    preparar: async (p) => {
      for (let i = 0; i < 10; i++) {
        await p.keyboard.press('Tab');
        if (
          await p.evaluate(() =>
            document.activeElement?.classList.contains('btn'),
          )
        )
          return;
      }
      throw new Error('Nenhum botão recebeu foco por Tab');
    },
  },
];

async function capturarEstado(
  pagina: Page,
  base: string,
  estado: Estado,
): Promise<Buffer> {
  await abrir(pagina, base, estado.rota);
  await estado.preparar(pagina);
  await pagina.waitForTimeout(300);
  return pagina.screenshot({
    fullPage: !estado.soViewport,
    animations: 'disabled',
  });
}

for (const estado of ESTADOS) {
  test('estado ' + estado.nome, async ({ page, context }, info) => {
    test.skip(
      estado.soLargura !== undefined &&
        estado.soLargura !== page.viewportSize()?.width,
      'só em ' + estado.soLargura + ' px',
    );
    const projeto = info.project.name;
    const comparador = await context.newPage();
    await comparador.goto('about:blank');
    const ref = await capturarEstado(page, baseDe('referencia'), estado);
    const ang = await capturarEstado(page, baseDe('producao'), estado);
    salvarPng(projeto, 'estado-' + estado.nome + '--referencia', ref);
    salvarPng(projeto, 'estado-' + estado.nome + '--angular', ang);
    const a = dimensoesPng(ref);
    const b = dimensoesPng(ang);
    await avaliar(
      comparador,
      projeto,
      'estado-' + estado.nome,
      'pagina',
      { png: ref, caixa: { x: 0, y: 0, w: a.largura, h: a.altura } },
      { png: ang, caixa: { x: 0, y: 0, w: b.largura, h: b.altura } },
    );
  });
}
