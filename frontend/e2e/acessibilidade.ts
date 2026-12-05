import type { Page } from '@playwright/test';

// Medição de acessibilidade no navegador real: contraste AA do texto visível e alvo de toque de 44px.

export type FalhaContraste = { texto: string; razao: number; minimo: number };
export type FalhaAlvo = { rotulo: string; largura: number; altura: number };

/** Texto visível com contraste abaixo de AA (4,5:1; 3:1 se for texto grande). */
export async function falhasDeContraste(page: Page): Promise<FalhaContraste[]> {
  return page.evaluate(() => {
    const canais = (cor: string): [number, number, number, number] | null => {
      const m = /rgba?\(([^)]+)\)/.exec(cor);
      if (!m) return null;
      const p = m[1]
        .split(/[ ,/]+/)
        .filter(Boolean)
        .map(Number);
      return [p[0], p[1], p[2], p[3] ?? 1];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const fundoDe = (el: Element): number[] => {
      let atual: Element | null = el;
      while (atual) {
        const c = canais(getComputedStyle(atual).backgroundColor);
        if (c && c[3] > 0.99) return c;
        atual = atual.parentElement;
      }
      return [255, 255, 255, 1];
    };
    const falhas: { texto: string; razao: number; minimo: number }[] = [];
    const vistos = new Set<Element>();
    const andador = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let no = andador.nextNode(); no; no = andador.nextNode()) {
      const texto = (no.textContent ?? '').trim();
      const el = no.parentElement;
      // aria-hidden = decoração (o ponto azul do título, que a marca manda ser azul): fora da medida.
      if (!texto || !el || vistos.has(el) || el.closest('[aria-hidden=true]'))
        continue;
      vistos.add(el);
      const estilo = getComputedStyle(el);
      const caixa = el.getBoundingClientRect();
      if (
        caixa.width < 2 ||
        caixa.height < 2 ||
        estilo.visibility === 'hidden' ||
        estilo.display === 'none' ||
        Number(estilo.opacity) === 0
      ) {
        continue;
      }
      const frente = canais(estilo.color);
      if (!frente) continue;
      const fundo = fundoDe(el);
      const mistura = frente
        .slice(0, 3)
        .map((v, i) => v * frente[3] + fundo[i] * (1 - frente[3]));
      const l1 = lum(mistura);
      const l2 = lum(fundo);
      const razao = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const px = parseFloat(estilo.fontSize);
      const negrito = Number(estilo.fontWeight) >= 700;
      const grande = px >= 24 || (px >= 18.66 && negrito);
      const minimo = grande ? 3 : 4.5;
      if (razao < minimo) {
        falhas.push({
          texto: texto.slice(0, 40),
          razao: Math.round(razao * 100) / 100,
          minimo,
        });
      }
    }
    return falhas;
  });
}

/** Links, botões e campos visíveis menores que 44 x 44 px (a bolinha do + e o avatar não contam: o alvo é o botão). */
export async function falhasDeAlvo(page: Page): Promise<FalhaAlvo[]> {
  return page.evaluate(() => {
    const falhas: { rotulo: string; largura: number; altura: number }[] = [];
    const alvos = document.querySelectorAll(
      'a, button, input, select, textarea, [role=button]',
    );
    for (const el of alvos) {
      const caixa = el.getBoundingClientRect();
      const estilo = getComputedStyle(el);
      if (
        caixa.width === 0 ||
        caixa.height === 0 ||
        estilo.visibility === 'hidden'
      )
        continue;
      if (el.closest('.sr-only')) continue;
      if (caixa.width < 43.5 || caixa.height < 43.5) {
        falhas.push({
          rotulo: (
            el.getAttribute('aria-label') ??
            el.textContent ??
            el.tagName
          )
            .trim()
            .slice(0, 40),
          largura: Math.round(caixa.width),
          altura: Math.round(caixa.height),
        });
      }
    }
    return falhas;
  });
}
