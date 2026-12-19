import { Injectable } from '@nestjs/common';
import { diaCivil } from '../../../comum/datas';
import { SITUACOES_QUE_OCUPAM } from '../../../ferias/regras';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type {
  CandidatoPendencia,
  ColetaPendencia,
  FontePendencia,
} from '../tipos';

// Origem AUSENCIA_EM_FERIAS (plano fase 2, task 10): atestado ou licenca que se sobpoem a
// ferias que ocupa o vinculo. O bloqueio duro (task 11) impede isso no futuro, mas o que ja
// existe precisa ser conferido com o contador (ferias suspendem em atestado, nao em toda
// licenca). A chave e a ausencia; o prazo e o fim da primeira ferias sobreposta.
const LIMITE_AUSENCIAS = 200;

type Periodo = { inicio: string; fim: string };

function paraPeriodo(linha: { inicio: Date; fim: Date }): Periodo {
  return { inicio: diaCivil(linha.inicio), fim: diaCivil(linha.fim) };
}

@Injectable()
export class FonteAusenciaFerias implements FontePendencia {
  readonly origem = 'AUSENCIA_EM_FERIAS' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      const [atestados, ferias, vinculos] = await Promise.all([
        tx.ausencia.findMany({
          where: {
            escritorioId,
            tipo: { in: ['ATESTADO', 'LICENCA'] },
            situacao: { in: SITUACOES_QUE_OCUPAM },
          },
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          take: LIMITE_AUSENCIAS + 1,
          select: { id: true, vinculoId: true, inicio: true, fim: true },
        }),
        tx.ausencia.findMany({
          where: {
            escritorioId,
            tipo: 'FERIAS',
            situacao: { in: SITUACOES_QUE_OCUPAM },
          },
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          select: { id: true, vinculoId: true, inicio: true, fim: true },
        }),
        tx.vinculo.findMany({
          where: { escritorioId },
          select: { id: true, empresaClienteId: true },
          take: LIMITE_AUSENCIAS * 4,
        }),
      ]);
      return { atestados, ferias, vinculos };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    const truncado = coleta.atestados.length > LIMITE_AUSENCIAS;
    const empresaPorVinculo = new Map(
      coleta.vinculos.map((v) => [v.id, v.empresaClienteId]),
    );
    const feriasPorVinculo = new Map<string, Periodo[]>();
    for (const f of coleta.ferias) {
      const lista = feriasPorVinculo.get(f.vinculoId) ?? [];
      lista.push(paraPeriodo(f));
      feriasPorVinculo.set(f.vinculoId, lista);
    }
    const candidatos: CandidatoPendencia[] = [];
    for (const a of coleta.atestados.slice(0, LIMITE_AUSENCIAS)) {
      const empresaClienteId = empresaPorVinculo.get(a.vinculoId);
      if (!empresaClienteId) continue;
      const periodo = paraPeriodo(a);
      const sobreposta = (feriasPorVinculo.get(a.vinculoId) ?? []).find(
        (f) => f.inicio <= periodo.fim && periodo.inicio <= f.fim,
      );
      if (!sobreposta) continue;
      candidatos.push({
        chave: `AUSEMFER:${a.id}`,
        empresaClienteId,
        vinculoId: a.vinculoId,
        titulo: tituloDaPendencia(
          'Atestado durante ferias: conferir com o contador',
        ),
        venceEm: sobreposta.fim,
      });
    }
    return { candidatos, completa: !truncado };
  }
}
