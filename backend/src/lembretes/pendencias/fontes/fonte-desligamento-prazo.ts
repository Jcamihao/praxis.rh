import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil, hojeEmSaoPaulo, somarDias } from '../../../comum/datas';
import {
  ALERTA_RESCISAO_DIAS,
  JANELA_DESLIGAMENTOS_DIAS,
  PRAZO_PAGAMENTO_RESCISAO_DIAS,
} from '../../../dp/regras/conferencia';
import { prazoPagamento } from '../../../dp/regras/desligamento';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { formatarDiaBr, tituloDaPendencia } from '../regras-pendencia';
import type {
  CandidatoPendencia,
  ColetaPendencia,
  FontePendencia,
} from '../tipos';

// Origem DESLIGAMENTO_PRAZO (DP fase 4, bloco H): pagamento da rescisao sem registro com o prazo
// do art. 477 a ALERTA_RESCISAO_DIAS (ou menos) de vencer. A fonte ancora no VINCULO com
// dataDesligamento: desligamento que nunca abriu no painel tambem gera lembrete. Vinculo reaberto
// (dataDesligamento nulo) nao gera nada. Coleta so le: quem materializa o processo e o painel.
const LIMITE_VINCULOS = 200;
// Fato mais recente que este corte ainda nao tem prazo dentro do alerta (fato + prazo > hoje + alerta).
const FATO_MAIS_RECENTE_DIAS =
  ALERTA_RESCISAO_DIAS - PRAZO_PAGAMENTO_RESCISAO_DIAS;

export const dia = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

export type VinculoComPrazo = {
  id: string;
  empresaClienteId: string;
  dataDesligamento: Date | null;
  pessoa: { nome: string };
  desligamentoProcesso: {
    dataFato: Date;
    pagoEm: Date | null;
    estado: string;
  } | null;
};

export function candidatoDoVinculo(
  vinculo: VinculoComPrazo,
  hoje: string,
): CandidatoPendencia | null {
  if (vinculo.dataDesligamento === null) return null;
  const dataFato = diaCivil(vinculo.dataDesligamento);
  if (!pagamentoPendente(vinculo.desligamentoProcesso, dataFato)) return null;
  const prazo = prazoPagamento(dataFato);
  if (prazo > somarDias(hoje, ALERTA_RESCISAO_DIAS)) return null;
  const situacao = prazo < hoje ? 'venceu' : 'vence em';
  return {
    chave: `DESLIG:${vinculo.id}:${prazo}`,
    empresaClienteId: vinculo.empresaClienteId,
    vinculoId: vinculo.id,
    titulo: tituloDaPendencia(
      `Pagamento da rescisao de ${vinculo.pessoa.nome} ${situacao} ${formatarDiaBr(prazo)}`,
    ),
    venceEm: prazo,
  };
}

// Sem processo, processo ancorado em outra data (fato remarcado: o painel ainda vai resetar o
// pagamento e o estado) ou processo ABERTO sem pagamento. CONCLUIDO sem pagoEm viola o invariante
// do processo: nao gera pendencia.
function pagamentoPendente(
  processo: VinculoComPrazo['desligamentoProcesso'],
  dataFato: string,
): boolean {
  if (processo === null) return true;
  if (diaCivil(processo.dataFato) !== dataFato) return true;
  return processo.estado === 'ABERTO' && processo.pagoEm === null;
}

@Injectable()
export class FonteDesligamentoPrazo implements FontePendencia {
  readonly origem = 'DESLIGAMENTO_PRAZO' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      const hoje = hojeEmSaoPaulo(new Date());
      const ids = await this.idsComPagamentoPendente(tx, escritorioId, hoje);
      const vinculos = await tx.vinculo.findMany({
        where: { escritorioId, id: { in: ids } },
        orderBy: [{ dataDesligamento: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          empresaClienteId: true,
          dataDesligamento: true,
          pessoa: { select: { nome: true } },
          desligamentoProcesso: {
            select: { dataFato: true, pagoEm: true, estado: true },
          },
        },
      });
      return {
        hoje,
        truncado: vinculos.length > LIMITE_VINCULOS,
        vinculos: vinculos.slice(0, LIMITE_VINCULOS),
      };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    const candidatos = coleta.vinculos
      .map((v) => candidatoDoVinculo(v, coleta.hoje))
      .filter((c): c is CandidatoPendencia => c !== null);
    return { candidatos, completa: !coleta.truncado };
  }

  // So o que pode virar candidato, filtrado no banco (o teto nao pode ser gasto com vinculo sem
  // pendencia): sem processo, processo ancorado em outra data ou processo ABERTO sem pagamento.
  // Uma linha a mais que o teto diz se a coleta foi truncada.
  private async idsComPagamentoPendente(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    hoje: string,
  ): Promise<string[]> {
    const de = somarDias(hoje, -JANELA_DESLIGAMENTOS_DIAS);
    const ate = somarDias(hoje, FATO_MAIS_RECENTE_DIAS);
    const linhas = await tx.$queryRaw<{ id: string }[]>`
      SELECT v."id"
      FROM "Vinculo" v
      LEFT JOIN "DesligamentoProcesso" p
        ON p."vinculoId" = v."id" AND p."escritorioId" = v."escritorioId"
      WHERE v."escritorioId" = ${escritorioId}
        AND v."dataDesligamento" BETWEEN ${de}::date AND ${ate}::date
        AND (
          p."vinculoId" IS NULL
          OR p."dataFato" <> v."dataDesligamento"
          OR (p."estado" = 'ABERTO' AND p."pagoEm" IS NULL)
        )
      ORDER BY v."dataDesligamento" ASC, v."id" ASC
      LIMIT ${LIMITE_VINCULOS + 1}`;
    return linhas.map((l) => l.id);
  }
}
