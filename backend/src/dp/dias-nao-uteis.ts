import type { Prisma } from '@prisma/client';
import { diaCivil, somarDias } from '../comum/datas';
import { diaParaData } from '../ponto/regras/datas-banco';

// Margem depois da ultima ocorrencia: cobre um prazo empurrado por emenda de feriados.
const MARGEM_DIAS = 30;

// Dias nao uteis cadastrados pelo escritorio entre as ocorrencias dadas (AAAA-MM-DD).
export async function diasNaoUteisDoEscritorio(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  ocorrencias: readonly string[],
): Promise<string[]> {
  if (ocorrencias.length === 0) return [];
  const ordenadas = [...ocorrencias].sort();
  const primeira = ordenadas[0];
  const ultima = somarDias(ordenadas[ordenadas.length - 1], MARGEM_DIAS);
  const linhas = await tx.diaNaoUtil.findMany({
    where: {
      escritorioId,
      dia: { gte: diaParaData(primeira), lte: diaParaData(ultima) },
    },
    select: { dia: true },
  });
  return linhas.map((l) => diaCivil(l.dia));
}
