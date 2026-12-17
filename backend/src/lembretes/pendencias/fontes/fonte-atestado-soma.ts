import { Injectable } from '@nestjs/common';
import {
  primeiraSomaQualificada,
  type PeriodoAfastamento,
  type PeriodoAusencia,
} from '../../../dp/regras/pendencias-afastamento';
import { SITUACOES_QUE_OCUPAM } from '../../../ferias/regras';
import { diaCivil } from '../../../comum/datas';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem ATESTADO_SOMA (plano DP fase 1, task 4): atestados/licencas do mesmo vinculo que
// somam mais de 15 dias dentro de uma janela de 60 dias, sem afastamento registrado cobrindo
// o periodo — a regra do art. 29-A da Lei 8.213 que a folha da empresa nao pode deixar de
// ver. A chave ancora na janela: renovar a janela com ausencias novas e chave nova (a antiga
// some da coleta e o motor resolve). Sem o modulo DP ligado nao ha sugestao.
const LIMITE_AUSENCIAS = 200;

@Injectable()
export class FonteAtestadoSoma implements FontePendencia {
  readonly origem = 'ATESTADO_SOMA' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      const ausencias = await tx.ausencia.findMany({
        where: {
          escritorioId,
          tipo: { in: ['ATESTADO', 'LICENCA'] },
          situacao: { in: [...SITUACOES_QUE_OCUPAM] },
          canceladoEm: null,
        },
        orderBy: { inicio: 'asc' },
        take: LIMITE_AUSENCIAS + 1,
      });
      const truncado = ausencias.length > LIMITE_AUSENCIAS;
      const visiveis = ausencias.slice(0, LIMITE_AUSENCIAS);
      const afastamentos = await tx.afastamento.findMany({
        where: { escritorioId },
        select: { vinculoId: true, inicio: true, fim: true },
      });
      const vinculos = await tx.vinculo.findMany({
        where: { id: { in: [...new Set(visiveis.map((a) => a.vinculoId))] } },
        select: { id: true, empresaClienteId: true },
      });
      return {
        truncado,
        porVinculo: agrupar(visiveis, afastamentos),
        empresas: new Map(vinculos.map((v) => [v.id, v.empresaClienteId])),
      };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    const candidatos = [];
    for (const [vinculoId, bloco] of coleta.porVinculo) {
      const soma = primeiraSomaQualificada(bloco.ausencias, bloco.afastamentos);
      if (soma === null) continue;
      const empresa = coleta.empresas.get(vinculoId);
      candidatos.push({
        chave: `ATSOMA:${vinculoId}:${soma.inicioJanela}`,
        ...(empresa === undefined ? {} : { empresaClienteId: empresa }),
        vinculoId,
        titulo: tituloDaPendencia(
          `Atestados somam ${soma.somaDias} dias: registre o afastamento`,
        ),
        venceEm: soma.venceEm,
      });
    }
    return { candidatos, completa: !coleta.truncado };
  }
}

function agrupar(
  ausencias: {
    vinculoId: string;
    inicio: Date;
    fim: Date;
  }[],
  afastamentos: { vinculoId: string; inicio: Date; fim: Date | null }[],
): Map<
  string,
  { ausencias: PeriodoAusencia[]; afastamentos: PeriodoAfastamento[] }
> {
  const mapa = new Map<
    string,
    { ausencias: PeriodoAusencia[]; afastamentos: PeriodoAfastamento[] }
  >();
  const entrada = (vinculoId: string) => {
    const atual = mapa.get(vinculoId) ?? { ausencias: [], afastamentos: [] };
    mapa.set(vinculoId, atual);
    return atual;
  };
  for (const a of ausencias) {
    entrada(a.vinculoId).ausencias.push({
      inicio: diaCivil(a.inicio),
      fim: diaCivil(a.fim),
    });
  }
  for (const af of afastamentos) {
    entrada(af.vinculoId).afastamentos.push({
      inicio: diaCivil(af.inicio),
      fim: af.fim ? diaCivil(af.fim) : null,
    });
  }
  return mapa;
}
