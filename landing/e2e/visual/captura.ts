import type { Page } from '@playwright/test';
import type { Caixa } from './comparacao';
import type { MapaSecoes } from './secoes';

export type Captura = {
  png: Buffer;
  largura: number;
  altura: number;
  caixas: Record<string, (Caixa & { alturaExata: number }) | null>;
};

/** Dimensões lidas do cabeçalho do PNG (IHDR). */
export function dimensoesPng(png: Buffer): { largura: number; altura: number } {
  return { largura: png.readUInt32BE(16), altura: png.readUInt32BE(20) };
}

async function medirCaixas(
  pagina: Page,
  secoes: MapaSecoes,
): Promise<Captura['caixas']> {
  return pagina.evaluate((mapa) => {
    const saida: Record<
      string,
      { x: number; y: number; w: number; h: number; alturaExata: number } | null
    > = {};
    for (const [nome, seletor] of Object.entries(mapa)) {
      const el = document.querySelector(seletor);
      if (!el) {
        saida[nome] = null;
        continue;
      }
      const r = el.getBoundingClientRect();
      const y = Math.round(r.top + window.scrollY);
      const x = Math.round(r.left + window.scrollX);
      saida[nome] = {
        x,
        y,
        w: Math.round(r.right + window.scrollX) - x,
        h: Math.round(r.bottom + window.scrollY) - y,
        alturaExata: r.height,
      };
    }
    return saida;
  }, secoes);
}

/** Captura a página inteira (rolagem no topo) e mede a caixa de cada seção. */
export async function capturar(
  pagina: Page,
  secoes: MapaSecoes,
): Promise<Captura> {
  await pagina.evaluate(() => window.scrollTo(0, 0));
  const caixas = await medirCaixas(pagina, secoes);
  const png = await pagina.screenshot({
    fullPage: true,
    animations: 'disabled',
  });
  return { png, ...dimensoesPng(png), caixas };
}
