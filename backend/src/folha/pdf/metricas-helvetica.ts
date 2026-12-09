import { paraWinAnsi } from './texto-pdf';

// Larguras do AFM (Helvetica e Helvetica-Bold) para ASCII 32..126, na ordem do codigo.
const ASCII_REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const ASCII_NEGRITO = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584,
  584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556,
  500, 389, 280, 389, 584,
];
const PRIMEIRO_ASCII = 32;
const ULTIMO_ASCII = 126;
const LARGURA_PADRAO = 556;

// Caracteres WinAnsi 0x80-0x9F com largura do AFM. Demais acima de 0x7E usam a letra base ou o padrao.
const EXTRAS_REGULAR: Record<number, number> = {
  0x80: 556,
  0x85: 1000,
  0x91: 222,
  0x92: 222,
  0x93: 333,
  0x94: 333,
  0x95: 350,
  0x96: 556,
  0x97: 1000,
};
const EXTRAS_NEGRITO: Record<number, number> = {
  0x80: 556,
  0x85: 1000,
  0x91: 278,
  0x92: 278,
  0x93: 500,
  0x94: 500,
  0x95: 350,
  0x96: 556,
  0x97: 1000,
};

function larguraDoCaractere(caractere: string, negrito: boolean): number {
  const winAnsi = paraWinAnsi(caractere);
  const base = winAnsi.normalize('NFD').charCodeAt(0);
  if (base >= PRIMEIRO_ASCII && base <= ULTIMO_ASCII) {
    return (negrito ? ASCII_NEGRITO : ASCII_REGULAR)[base - PRIMEIRO_ASCII];
  }
  const extras = negrito ? EXTRAS_NEGRITO : EXTRAS_REGULAR;
  return extras[base] ?? LARGURA_PADRAO;
}

export function larguraTexto(
  texto: string,
  tamanho: number,
  negrito = false,
): number {
  const unidades = Array.from(texto).reduce(
    (soma, caractere) => soma + larguraDoCaractere(caractere, negrito),
    0,
  );
  return (unidades * tamanho) / 1000;
}

export function ajustarAoLargura(
  texto: string,
  larguraMaxima: number,
  tamanho: number,
  negrito = false,
): string {
  if (larguraTexto(texto, tamanho, negrito) <= larguraMaxima) return texto;
  const caracteres = Array.from(texto);
  let corte = caracteres.length;
  while (
    corte > 0 &&
    larguraTexto(
      caracteres.slice(0, corte).join('') + '...',
      tamanho,
      negrito,
    ) > larguraMaxima
  ) {
    corte -= 1;
  }
  return caracteres.slice(0, corte).join('') + '...';
}

export function quebrarLinhas(
  texto: string,
  larguraMaxima: number,
  tamanho: number,
  negrito = false,
): string[] {
  const medir = (trecho: string): number =>
    larguraTexto(trecho, tamanho, negrito);
  const linhas: string[] = [];
  let linhaAtual = '';
  for (const palavra of texto.split(' ')) {
    const candidata = linhaAtual === '' ? palavra : `${linhaAtual} ${palavra}`;
    if (medir(candidata) <= larguraMaxima) {
      linhaAtual = candidata;
      continue;
    }
    if (linhaAtual !== '') linhas.push(linhaAtual);
    const pedacos = partirPorLargura(palavra, larguraMaxima, medir);
    linhas.push(...pedacos.slice(0, -1));
    linhaAtual = pedacos[pedacos.length - 1];
  }
  linhas.push(linhaAtual);
  return linhas;
}

function partirPorLargura(
  palavra: string,
  larguraMaxima: number,
  medir: (trecho: string) => number,
): string[] {
  const pedacos: string[] = [];
  let pedaco = '';
  for (const caractere of Array.from(palavra)) {
    if (pedaco !== '' && medir(pedaco + caractere) > larguraMaxima) {
      pedacos.push(pedaco);
      pedaco = '';
    }
    pedaco += caractere;
  }
  pedacos.push(pedaco);
  return pedacos;
}
