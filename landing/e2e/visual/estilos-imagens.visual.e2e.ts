import { expect, test, type Page } from '@playwright/test';
import { abrir, baseDe } from './estabilizar';

const PROPRIEDADES = [
  'color',
  'backgroundColor',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'width',
  'height',
  'borderTopWidth',
  'borderTopColor',
  'borderRadius',
  'display',
  'position',
  'gap',
  'boxShadow',
];

const ELEMENTOS_CHAVE: Record<string, string[]> = {
  '/': [
    'body',
    '.skip',
    '#topo-nav',
    '.logo',
    '.nav-links a',
    '.nav-login',
    '.nav-toggle',
    '.btn-sky',
    '.hero',
    '.hero h1',
    '.hero-sub',
    '.hero-actions',
    '.stage',
    '.browser',
    '.phone',
    '.section',
    '.sec-head .num',
    '.section h2',
    '.pack',
    '.lead',
    '.feature',
    '.feature-tag',
    '.feature h3',
    '.feature p',
    '.step',
    '.step-n',
    '.step h3',
    '.step p',
    '.soon',
    '.chips li',
    '.notify .input',
    '.notify .label',
    '.error',
    '.faq details',
    '.faq summary',
    '.faq .answer',
    '.cta',
    '.cta h2',
    '.footer',
    '.footer small',
  ],
  '/contratar/': [
    'body',
    '.page-head',
    '.page-head h1',
    '.page-head p',
    '.form-card',
    'fieldset',
    'legend',
    'label',
    '.input',
    '.opt',
    '.consent',
    '.form-actions',
    '.btn-dark',
    '.muted',
    '.footer',
  ],
};

async function estilosDe(
  pagina: Page,
  seletores: string[],
): Promise<Record<string, Record<string, string> | null>> {
  return pagina.evaluate(
    ({ lista, props }) => {
      const saida: Record<string, Record<string, string> | null> = {};
      for (const seletor of lista) {
        const el = document.querySelector(seletor);
        if (!el) {
          saida[seletor] = null;
          continue;
        }
        const css = getComputedStyle(el) as unknown as Record<string, string>;
        saida[seletor] = Object.fromEntries(props.map((p) => [p, css[p]]));
      }
      return saida;
    },
    { lista: seletores, props: PROPRIEDADES },
  );
}

type Imagem = Record<string, string | number | null>;

async function imagensDe(pagina: Page): Promise<Imagem[]> {
  return pagina.evaluate(() =>
    [...document.querySelectorAll('main img')].map((img) => {
      const el = img as HTMLImageElement;
      const atr = (n: string) => el.getAttribute(n);
      return {
        src: atr('src'),
        srcset: atr('srcset'),
        sizes: atr('sizes'),
        width: atr('width'),
        height: atr('height'),
        loading: atr('loading'),
        decoding: atr('decoding'),
        fetchpriority: atr('fetchpriority'),
        alt: atr('alt'),
        currentSrc: el.currentSrc.replace(location.origin, ''),
        naturalWidth: el.naturalWidth,
        larguraRenderizada: Math.round(el.getBoundingClientRect().width),
      };
    }),
  );
}

for (const rota of Object.keys(ELEMENTOS_CHAVE)) {
  test('estilos computados ' + rota, async ({ page }) => {
    await abrir(page, baseDe('referencia'), rota);
    const ref = await estilosDe(page, ELEMENTOS_CHAVE[rota]);
    await abrir(page, baseDe('producao'), rota);
    const ang = await estilosDe(page, ELEMENTOS_CHAVE[rota]);
    for (const seletor of ELEMENTOS_CHAVE[rota]) {
      expect.soft(ang[seletor], rota + ' ' + seletor).toEqual(ref[seletor]);
    }
  });
}

for (const rota of Object.keys(ELEMENTOS_CHAVE)) {
  test(
    'sem erro nem aviso de console (build de desenvolvimento, hidratação) ' +
      rota,
    async ({ page }) => {
      const problemas: string[] = [];
      page.on(
        'console',
        (m) =>
          ['error', 'warning'].includes(m.type()) &&
          problemas.push(m.type() + ': ' + m.text()),
      );
      page.on('pageerror', (e) => problemas.push('pageerror: ' + e.message));
      await abrir(page, baseDe('desenvolvimento'), rota);
      expect(problemas).toEqual([]);
    },
  );
}

test('imagens: src, srcset, sizes e imagem escolhida', async ({ page }) => {
  await abrir(page, baseDe('referencia'), '/');
  const ref = await imagensDe(page);
  await abrir(page, baseDe('producao'), '/');
  const ang = await imagensDe(page);
  expect(ref.length).toBe(10);
  expect(ang.length).toBe(ref.length);
  ref.forEach((imagem, i) =>
    expect.soft(ang[i], 'imagem ' + i).toEqual(imagem),
  );
});
