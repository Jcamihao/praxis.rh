import { Injectable } from '@nestjs/common';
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
  desligamentoProcesso: { pagoEm: Date | null; estado: string } | null;
};

export function candidatoDoVinculo(
  vinculo: VinculoComPrazo,
  hoje: string,
): CandidatoPendencia | null {
  if (vinculo.dataDesligamento === null) return null;
  if (!pagamentoPendente(vinculo.desligamentoProcesso)) return null;
  const prazo = prazoPagamento(diaCivil(vinculo.dataDesligamento));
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

// Sem processo, ou processo ABERTO sem pagamento. CONCLUIDO sem pagoEm viola o invariante do
// processo: nao gera pendencia.
function pagamentoPendente(
  processo: { pagoEm: Date | null; estado: string } | null,
): boolean {
  if (processo === null) return true;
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
      const vinculos = await tx.vinculo.findMany({
        where: {
          escritorioId,
          dataDesligamento: {
            gte: dia(somarDias(hoje, -JANELA_DESLIGAMENTOS_DIAS)),
            lte: dia(somarDias(hoje, FATO_MAIS_RECENTE_DIAS)),
          },
          // So o que pode virar candidato: o filtro do banco mantem o teto de listagem para
          // vinculos que realmente pendem (sem isso, 200 vinculos sem pendencia travam a coleta).
          OR: [
            { desligamentoProcesso: { is: null } },
            {
              desligamentoProcesso: {
                is: { estado: 'ABERTO', pagoEm: null },
              },
            },
          ],
        },
        orderBy: { dataDesligamento: 'asc' },
        take: LIMITE_VINCULOS + 1,
        select: {
          id: true,
          empresaClienteId: true,
          dataDesligamento: true,
          pessoa: { select: { nome: true } },
          desligamentoProcesso: { select: { pagoEm: true, estado: true } },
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
}
