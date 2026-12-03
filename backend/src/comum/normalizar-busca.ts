// Sem acento e sem diferenca de caixa: a comparacao de qualquer busca por texto.
export function normalizarParaBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
