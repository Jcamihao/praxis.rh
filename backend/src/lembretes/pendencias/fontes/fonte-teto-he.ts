import { Injectable } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo, somarDias } from '../../../comum/datas';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem FOLHA_TETO_HE: consolidacao (ABERTA ou CONSOLIDADA) com horas extras acima do teto mensal
// do mestre. A chave e vinculo + competencia: refazer o consolidado abaixo do teto tira o candidato
// da coleta e o motor resolve. So roda com FOLHA ativa. Prazo: fim da competencia + 5 dias, nunca
// no passado.
const LIMITE_CONSOLIDACOES = 200;
const DIAS_APOS_COMPETENCIA = 5;

type Competencia = { ano: number; mes: number };

function rotuloCompetencia({ ano, mes }: Competencia): string {
  return `${String(mes).padStart(2, '0')}/${ano}`;
}

function prazoDaCompetencia(competencia: Competencia, hoje: string): string {
  const ultimoDia = diaCivil(
    new Date(Date.UTC(competencia.ano, competencia.mes, 0)),
  );
  const prazo = somarDias(ultimoDia, DIAS_APOS_COMPETENCIA);
  return prazo < hoje ? hoje : prazo;
}

@Injectable()
export class FonteTetoHe implements FontePendencia {
  readonly origem = 'FOLHA_TETO_HE' as const;
  readonly modulo = 'FOLHA' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA')))
        return null;
      const consolidacoes = await tx.consolidacaoVinculo.findMany({
        where: {
          escritorioId,
          competencia: { estado: { in: ['ABERTA', 'CONSOLIDADA'] } },
          dados: { path: ['minutosHeAcimaDoTeto'], gt: 0 },
        },
        orderBy: [
          { competencia: { ano: 'asc' } },
          { competencia: { mes: 'asc' } },
          { vinculoId: 'asc' },
        ],
        take: LIMITE_CONSOLIDACOES + 1,
        select: {
          vinculoId: true,
          empresaClienteId: true,
          competencia: { select: { ano: true, mes: true } },
          vinculo: {
            select: { pessoaId: true, pessoa: { select: { nome: true } } },
          },
        },
      });
      return {
        hoje: hojeEmSaoPaulo(new Date()),
        truncado: consolidacoes.length > LIMITE_CONSOLIDACOES,
        consolidacoes: consolidacoes.slice(0, LIMITE_CONSOLIDACOES),
      };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    return {
      candidatos: coleta.consolidacoes.map((c) => {
        const rotulo = `Horas extras acima do teto ${rotuloCompetencia(c.competencia)}`;
        return {
          chave: `TETOHE:${c.vinculoId}:${c.competencia.ano}-${String(c.competencia.mes).padStart(2, '0')}`,
          empresaClienteId: c.empresaClienteId,
          pessoaId: c.vinculo.pessoaId,
          vinculoId: c.vinculoId,
          titulo: tituloDaPendencia(
            c.vinculo.pessoa?.nome
              ? `${rotulo} - ${c.vinculo.pessoa.nome}`
              : rotulo,
          ),
          venceEm: prazoDaCompetencia(c.competencia, coleta.hoje),
        };
      }),
      completa: !coleta.truncado,
    };
  }
}
