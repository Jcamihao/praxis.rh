// Larguras da fonte Helvetica (AFM) para ASCII 32..126; demais caracteres usam a letra base ou a largura padrao.
const LARGURAS_ASCII = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const LARGURA_PADRAO = 556;
const FATOR_NEGRITO = 1.25;
const PRIMEIRO_ASCII = 32;
const ULTIMO_ASCII = 126;

function larguraDoCaractere(caractere: string): number {
  const base = caractere.normalize('NFD').charAt(0);
  const codigo = base.charCodeAt(0);
  if (codigo < PRIMEIRO_ASCII || codigo > ULTIMO_ASCII) return LARGURA_PADRAO;
  return LARGURAS_ASCII[codigo - PRIMEIRO_ASCII];
}

export function larguraTexto(
  texto: string,
  tamanho: number,
  negrito = false,
): number {
  const unidades = Array.from(texto).reduce(
    (soma, caractere) => soma + larguraDoCaractere(caractere),
    0,
  );
  const fator = negrito ? FATOR_NEGRITO : 1;
  return (unidades * tamanho * fator) / 1000;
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
