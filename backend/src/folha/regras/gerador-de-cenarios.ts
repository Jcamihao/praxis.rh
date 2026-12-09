// Sequencia pseudoaleatoria deterministica (mulberry32) para testes de propriedade.
// Devolve inteiros em [0, maximo]; semente fixa reproduz o mesmo conjunto de cenarios.
export function geradorInteiro(semente: number): (maximo: number) => number {
  let estado = semente >>> 0;
  return (maximo) => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (maximo + 1));
  };
}
