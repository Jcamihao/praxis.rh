// Varredura de pessoas por lotes, da mais recente para a mais antiga (criadoEm desc, id desc).
// Funcao pura: o banco entra por lerLote, que deve rodar na mesma transacao de tenant de quem chama.
// Nome e a forma como o banco devolve (cifrado): quem decide se casa e o predicado `casa`.
export const TAMANHO_LOTE = 500;
export const TETO_LIDAS = 5000;

export type LinhaVarrida = { id: string; nome: string };
export type LerLote = (
  cursor: string | null,
  tamanho: number,
) => Promise<LinhaVarrida[]>;

export type OpcoesVarredura<T> = {
  lerLote: LerLote;
  casa: (linha: LinhaVarrida) => T | null;
  limite?: number;
  tamanhoLote?: number;
};

// Para quando achar `limite` resultados, ou quando ler TETO_LIDAS linhas, ou quando o lote vier curto.
export async function varrerPessoas<T>({
  lerLote,
  casa,
  limite = Infinity,
  tamanhoLote = TAMANHO_LOTE,
}: OpcoesVarredura<T>): Promise<T[]> {
  const achados: T[] = [];
  let lidas = 0;
  let cursor: string | null = null;
  while (lidas < TETO_LIDAS && achados.length < limite) {
    const pedido = Math.min(tamanhoLote, TETO_LIDAS - lidas);
    const lote = await lerLote(cursor, pedido);
    for (const linha of lote) {
      lidas += 1;
      const casado = casa(linha);
      if (casado !== null) achados.push(casado);
      if (achados.length >= limite) break;
    }
    if (lote.length < pedido) break;
    cursor = lote[lote.length - 1].id;
  }
  return achados;
}

// Argumentos do Prisma para um lote: mesma ordem da listagem; a partir do cursor, pula a linha dele.
export function criterioDeLote(cursor: string | null, tamanho: number) {
  return {
    orderBy: [{ criadoEm: 'desc' as const }, { id: 'desc' as const }],
    take: tamanho,
    ...(cursor === null ? {} : { cursor: { id: cursor }, skip: 1 }),
  };
}
