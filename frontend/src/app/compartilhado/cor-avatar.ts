const TOTAL_CORES = 5;

/** Índice 1 a 5 da cor pastel do avatar, tirado do nome: a mesma pessoa tem sempre a mesma cor. */
export function indiceCorAvatar(nome: string): number {
  let soma = 0;
  for (const letra of nome.trim().toLowerCase()) soma += letra.codePointAt(0)!;
  return (soma % TOTAL_CORES) + 1;
}
