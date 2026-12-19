import type { Prisma } from '@prisma/client';
import { isTipoDesconto, type DescontoAprovado } from './regras/descontos';

type Tx = Prisma.TransactionClient;

// Leitura dos descontos APROVADOS (so esses entram no calculo e na conferencia do fechamento).
async function lerAprovados(
  tx: Tx,
  escritorioId: string,
  competenciaId: string,
  vinculoId?: string,
) {
  return tx.descontoFolha.findMany({
    where: {
      escritorioId,
      competenciaId,
      situacao: 'APROVADO',
      ...(vinculoId ? { vinculoId } : {}),
    },
    select: { vinculoId: true, tipo: true, valorCentavos: true },
  });
}

function paraDescontoAprovado(tipo: string, valor: number): DescontoAprovado {
  if (!isTipoDesconto(tipo)) throw new Error('tipo de desconto invalido');
  return { tipo, valor };
}

export async function descontosAprovadosDoVinculo(
  tx: Tx,
  escritorioId: string,
  competenciaId: string,
  vinculoId: string,
): Promise<DescontoAprovado[]> {
  const linhas = await lerAprovados(tx, escritorioId, competenciaId, vinculoId);
  return linhas.map((l) => paraDescontoAprovado(l.tipo, l.valorCentavos));
}

export async function descontosAprovadosDaCompetencia(
  tx: Tx,
  escritorioId: string,
  competenciaId: string,
): Promise<Map<string, DescontoAprovado[]>> {
  const porVinculo = new Map<string, DescontoAprovado[]>();
  for (const linha of await lerAprovados(tx, escritorioId, competenciaId)) {
    const lista = porVinculo.get(linha.vinculoId) ?? [];
    lista.push(paraDescontoAprovado(linha.tipo, linha.valorCentavos));
    porVinculo.set(linha.vinculoId, lista);
  }
  return porVinculo;
}
