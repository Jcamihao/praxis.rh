import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diasNaoUteisDoEscritorio } from '../dp/dias-nao-uteis';
import { diaParaData } from '../ponto/regras/datas-banco';
import {
  janelaDiasNaoUteis,
  obrigacoesDoMes,
  type Obrigacao,
} from './regras/obrigacoes';
import { parseObrigacoes } from './regras/obrigacoes-parse';

const logger = new Logger('ObrigacoesTabela');

// Tabela OBRIGACOES (nacional). Uma vigencia por data: sem linha vigente, ou com duas
// (sobreposicao, logada), nao ha obrigacao. Falha fechada: vira lista vazia, nunca erro.
export async function obrigacoesVigentes(
  tx: Prisma.TransactionClient,
  dia: string,
): Promise<Obrigacao[]> {
  const data = diaParaData(dia);
  const linhas = await tx.tabelaLegal.findMany({
    where: {
      escritorioId: null,
      tipo: 'OBRIGACOES',
      de: { lte: data },
      OR: [{ ate: null }, { ate: { gte: data } }],
    },
    select: { parametros: true },
    take: 2,
  });
  if (linhas.length > 1) {
    logger.warn(
      JSON.stringify({ evento: 'tabela_obrigacoes_sobreposta', dia }),
    );
  }
  if (linhas.length !== 1) return [];
  const { obrigacoes, avisos } = parseObrigacoes(linhas[0].parametros);
  for (const motivo of avisos) {
    logger.warn(
      JSON.stringify({
        evento: 'tabela_obrigacoes_entrada_descartada',
        motivo,
      }),
    );
  }
  return obrigacoes;
}

// Calendario do mes de "hoje" para a tela inicial (so quando FOLHA esta ligada).
export async function obrigacoesDoMesDoEscritorio(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  hoje: string,
): Promise<{ codigo: string; rotulo: string; venceEm: string }[]> {
  const obrigacoes = await obrigacoesVigentes(tx, hoje);
  const diasNaoUteis = await diasNaoUteisDoEscritorio(
    tx,
    escritorioId,
    janelaDiasNaoUteis(hoje),
  );
  return obrigacoesDoMes(obrigacoes, hoje, diasNaoUteis);
}
