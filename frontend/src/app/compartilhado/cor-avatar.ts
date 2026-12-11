const TOTAL_CORES = 5;
const MULTIPLICADOR_HASH = 31;

/** Índice 1 a 5 do pastel do avatar, tirado do nome (hash do protótipo): a mesma pessoa tem sempre a mesma cor. */
export function indiceCorAvatar(nome: string): number {
  let hash = 0;
  for (const letra of nome.trim()) {
    hash = (hash * MULTIPLICADOR_HASH + letra.charCodeAt(0)) >>> 0;
  }
  return (hash % TOTAL_CORES) + 1;
}
