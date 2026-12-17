export interface TopoDeSecao {
  readonly id: string;
  readonly topo: number;
}

/**
 * Seção ativa: a última da lista cujo topo já alcançou a linha de referência.
 * No fim da página, a última seção da lista sempre é a ativa.
 */
export function secaoAtivaPorTopo(
  secoes: readonly TopoDeSecao[],
  linha: number,
  fimDaPagina = false,
): string | null {
  if (fimDaPagina) {
    return secoes.at(-1)?.id ?? null;
  }
  let ativa: string | null = null;
  for (const secao of secoes) {
    if (secao.topo <= linha) {
      ativa = secao.id;
    }
  }
  return ativa;
}
