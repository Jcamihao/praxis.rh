import type { Page } from '@playwright/test';

export type Comparacao = {
  larguraA: number;
  alturaA: number;
  larguraB: number;
  alturaB: number;
  pixels: number;
  diferentes: number;
  percentual: number;
  /** PNG do diff em base64: vermelho onde difere, cinza claro onde igual. */
  diffPng: string;
};

/** Limiar por canal somado (0 a 765): acima disso o pixel conta como diferente. */
const LIMIAR = 30;

/**
 * Compara dois PNGs pixel a pixel dentro do Chromium (canvas), sem dependência nova.
 * Área fora de uma das imagens conta como diferente.
 */
export async function comparar(pagina: Page, a: Buffer, b: Buffer): Promise<Comparacao> {
  return pagina.evaluate(
    async ({ da, db, limiar }) => {
      const carrega = (src: string) =>
        new Promise<HTMLImageElement>((ok, falha) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = () => falha(new Error('imagem inválida'));
          img.src = src;
        });
      const [ia, ib] = await Promise.all([carrega(da), carrega(db)]);
      const largura = Math.max(ia.width, ib.width);
      const altura = Math.max(ia.height, ib.height);
      const pixelsDe = (img: HTMLImageElement) => {
        const c = document.createElement('canvas');
        c.width = largura;
        c.height = altura;
        const x = c.getContext('2d') as CanvasRenderingContext2D;
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, largura, altura).data;
      };
      const pa = pixelsDe(ia);
      const pb = pixelsDe(ib);
      const saida = document.createElement('canvas');
      saida.width = largura;
      saida.height = altura;
      const sx = saida.getContext('2d') as CanvasRenderingContext2D;
      const imagem = sx.createImageData(largura, altura);
      let diferentes = 0;
      for (let i = 0; i < largura * altura; i++) {
        const k = i * 4;
        const soma =
          Math.abs(pa[k] - pb[k]) + Math.abs(pa[k + 1] - pb[k + 1]) + Math.abs(pa[k + 2] - pb[k + 2]) + Math.abs(pa[k + 3] - pb[k + 3]);
        if (soma > limiar) {
          diferentes++;
          imagem.data.set([255, 0, 0, 255], k);
        } else {
          const cinza = Math.round((pa[k] + pa[k + 1] + pa[k + 2]) / 3 * 0.3 + 178);
          imagem.data.set([cinza, cinza, cinza, 255], k);
        }
      }
      sx.putImageData(imagem, 0, 0);
      const pixels = largura * altura;
      return {
        larguraA: ia.width,
        alturaA: ia.height,
        larguraB: ib.width,
        alturaB: ib.height,
        pixels,
        diferentes,
        percentual: pixels ? Math.round((diferentes / pixels) * 10000) / 100 : 0,
        diffPng: saida.toDataURL('image/png').split(',')[1],
      };
    },
    { da: dataUrl(a), db: dataUrl(b), limiar: LIMIAR },
  );
}

function dataUrl(png: Buffer): string {
  return `data:image/png;base64,${png.toString('base64')}`;
}
