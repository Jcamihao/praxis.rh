import type { Page } from '@playwright/test';

const CSS_SEM_ANIMACAO = `
*, *::before, *::after {
  animation: none !important;
  transition: none !important;
  scroll-behavior: auto !important;
  caret-color: transparent !important;
}`;

const ANO_FIXO = '2026';

/** Rola a página até o fim e volta, para disparar as imagens loading="lazy". */
async function carregarImagensLazy(pagina: Page): Promise<void> {
  await pagina.evaluate(async () => {
    const passo = Math.max(200, window.innerHeight / 2);
    for (let y = 0; y <= document.documentElement.scrollHeight; y += passo) {
      window.scrollTo(0, y);
      await new Promise((ok) => setTimeout(ok, 40));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((ok) => setTimeout(ok, 100));
    window.scrollTo(0, 0);
  });
  await pagina.waitForFunction(() =>
    [...document.images]
      .filter((img) => img.getClientRects().length > 0)
      .every((img) => img.complete),
  );
}

/** Abre a rota e deixa a página igual nos dois lados: fontes, imagens, sem animação, ano fixo. */
export async function abrir(
  pagina: Page,
  base: string,
  rota: string,
): Promise<void> {
  await pagina.goto(base + rota, { waitUntil: 'load' });
  await pagina.addStyleTag({ content: CSS_SEM_ANIMACAO });
  await pagina.evaluate(() => document.fonts.ready);
  await carregarImagensLazy(pagina);
  await pagina.evaluate((ano) => {
    document
      .querySelectorAll('[data-year]')
      .forEach((el) => (el.textContent = ano));
  }, ANO_FIXO);
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.waitForTimeout(150);
}

export function baseDe(nome: string): string {
  const porta = process.env['VISUAL_PORTA_' + nome.toUpperCase()];
  if (!porta) throw new Error('Servidor ' + nome + ' não subiu');
  return 'http://127.0.0.1:' + porta;
}
