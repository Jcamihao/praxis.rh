import type { Page } from '@playwright/test';

export type Caixa = { x: number; y: number; w: number; h: number };

export type Comparacao = {
  alturaA: number;
  alturaB: number;
  pixels: number;
  diferentes: number;
  percentual: number;
  /** PNG do diff em base64: vermelho onde difere, cinza claro onde igual. */
  diffPng: string;
};

/** Limiar de cor tolerante a antialiasing (mesma escala do pixelmatch: 0 a 1). */
export const LIMIAR_COR = 0.1;

/**
 * Compara dois PNGs (recortando cada um pela sua caixa) dentro do Chromium, sem dependência de PNG.
 * Distância de cor YIQ como no pixelmatch; área fora de uma das imagens conta como diferente.
 */
export async function comparar(
  pagina: Page,
  a: Buffer,
  caixaA: Caixa,
  b: Buffer,
  caixaB: Caixa,
): Promise<Comparacao> {
  return pagina.evaluate(
    async ({ da, db, ca, cb, limiar }) => {
      const carrega = (src: string) =>
        new Promise<HTMLImageElement>((ok, falha) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = () => falha(new Error('imagem inválida'));
          img.src = src;
        });
      const [ia, ib] = await Promise.all([carrega(da), carrega(db)]);
      const largura = Math.max(ca.w, cb.w);
      const altura = Math.max(ca.h, cb.h);
      const recorta = (
        img: HTMLImageElement,
        c: { x: number; y: number; w: number; h: number },
      ) => {
        const tela = document.createElement('canvas');
        tela.width = largura;
        tela.height = altura;
        const ctx = tela.getContext('2d', {
          willReadFrequently: true,
        }) as CanvasRenderingContext2D;
        ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
        return ctx.getImageData(0, 0, largura, altura).data;
      };
      const pa = recorta(ia, ca);
      const pb = recorta(ib, cb);
      const maximo = 35215 * limiar * limiar;
      const sobreBranco = (c: number, alfa: number) => 255 + (c - 255) * alfa;
      const yiq = (d: Uint8ClampedArray, k: number) => {
        const alfa = d[k + 3] / 255;
        const r = sobreBranco(d[k], alfa);
        const g = sobreBranco(d[k + 1], alfa);
        const bl = sobreBranco(d[k + 2], alfa);
        return [
          0.29889531 * r + 0.58662247 * g + 0.11448223 * bl,
          0.59597799 * r - 0.2741761 * g - 0.32180189 * bl,
          0.21147017 * r - 0.52261711 * g + 0.31114694 * bl,
        ];
      };
      const saida = document.createElement('canvas');
      saida.width = largura;
      saida.height = altura;
      const sx = saida.getContext('2d') as CanvasRenderingContext2D;
      const imagem = sx.createImageData(largura, altura);
      let diferentes = 0;
      for (let i = 0; i < largura * altura; i++) {
        const k = i * 4;
        const [y1, i1, q1] = yiq(pa, k);
        const [y2, i2, q2] = yiq(pb, k);
        const delta =
          0.5053 * (y1 - y2) ** 2 +
          0.299 * (i1 - i2) ** 2 +
          0.1957 * (q1 - q2) ** 2;
        if (delta > maximo) {
          diferentes++;
          imagem.data.set([255, 0, 0, 255], k);
        } else {
          const cinza = Math.round(y1 * 0.3 + 178);
          imagem.data.set([cinza, cinza, cinza, 255], k);
        }
      }
      sx.putImageData(imagem, 0, 0);
      const pixels = largura * altura;
      return {
        alturaA: ca.h,
        alturaB: cb.h,
        pixels,
        diferentes,
        percentual: pixels
          ? Math.round((diferentes / pixels) * 100000) / 1000
          : 0,
        diffPng: saida.toDataURL('image/png').split(',')[1],
      };
    },
    {
      da: dataUrl(a),
      db: dataUrl(b),
      ca: caixaA,
      cb: caixaB,
      limiar: LIMIAR_COR,
    },
  );
}

function dataUrl(png: Buffer): string {
  return 'data:image/png;base64,' + png.toString('base64');
}
