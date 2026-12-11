import { test, type Page } from '@playwright/test';
import { dimensoesPng } from './captura';
import { avaliar, salvarPng } from './medicao';
import { abrir, baseDe } from './estabilizar';
import type { NomeAmbiente } from './servidores';

type Estado = {
  nome: string;
  rota: string;
  /** Build do Angular: os estados com envio usam o de desenvolvimento (endereço SEU_ID simula o envio). */
  angular: NomeAmbiente;
  soLargura?: number;
  soViewport?: boolean;
  preparar: (pagina: Page) => Promise<void>;
};

const CNPJ_VALIDO = '11222333000181';

async function preencherContratar(pagina: Page): Promise<void> {
  await pagina.fill('#razao', 'Empresa Exemplo Ltda');
  await pagina.fill('#cnpj', CNPJ_VALIDO);
  await pagina.fill('#nome', 'Maria Souza');
  await pagina.fill('#email', 'maria@exemplo.com.br');
  await pagina.fill('#telefone', '11987654321');
  await pagina.check('#aceite');
}

const ESTADOS: Estado[] = [
  {
    nome: 'menu-aberto',
    rota: '/',
    angular: 'producao',
    soLargura: 390,
    preparar: async (p) => {
      await p.click('.nav-toggle');
      await p.waitForSelector('#menu-celular:not([hidden])');
    },
  },
  {
    nome: 'pergunta-aberta',
    rota: '/',
    angular: 'producao',
    preparar: async (p) => {
      await p.click('.faq details:first-child summary');
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    nome: 'foco-teclado-botao',
    rota: '/',
    angular: 'producao',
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
  {
    nome: 'erro-validacao-aviso',
    rota: '/',
    angular: 'producao',
    preparar: async (p) => {
      await p.click('#em-breve button[type=submit]');
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    nome: 'erro-validacao-contratar',
    rota: '/contratar/',
    angular: 'producao',
    preparar: async (p) => {
      await p.click('#form-contratar button[type=submit]');
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    nome: 'sucesso-aviso',
    rota: '/',
    angular: 'desenvolvimento',
    preparar: async (p) => {
      await p.fill('#aviso-email', 'maria@exemplo.com.br');
      await p.click('#em-breve button[type=submit]');
      await p.getByText('Pronto. A gente avisa').waitFor();
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    nome: 'sucesso-contratar',
    rota: '/contratar/',
    angular: 'desenvolvimento',
    preparar: async (p) => {
      await preencherContratar(p);
      await p.click('#form-contratar button[type=submit]');
      await p.getByRole('heading', { name: /Tudo certo/ }).waitFor();
      await p.evaluate(() => window.scrollTo(0, 0));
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
    const ang = await capturarEstado(page, baseDe(estado.angular), estado);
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
