import { Injectable } from '@nestjs/common';
import { diasNaoUteisDoEscritorio } from '../dp/dias-nao-uteis';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  anoMesDe,
  competenciaAnterior,
  folhaAtrasada,
  primeiroDiaDoMes,
  quintoDiaUtil,
  type EstadoFolha,
} from './regras/prazo-folha';

// Teto do resumo do Inicio. A fonte de pendencia pede mais e avisa quando a lista foi cortada.
export const LIMITE_EMPRESAS_INICIO = 50;

export type ResumoFolhaEmpresa = {
  empresaClienteId: string;
  nome: string;
  ano: number;
  mes: number;
  estado: EstadoFolha;
  prazo: string;
  atrasada: boolean;
};

export type ResumoFolha = {
  empresas: ResumoFolhaEmpresa[];
  truncado: boolean;
};

// Folha por empresa-cliente com vinculo ativo, na competencia do mes anterior a "hoje".
// Le so estado de competencia e nome de empresa (sem dado de pessoa).
@Injectable()
export class ResumoFolhaService {
  constructor(private readonly tenant: TenantPrismaService) {}

  async resumoPorEmpresa(
    escritorioId: string,
    hoje: string,
    limite: number = LIMITE_EMPRESAS_INICIO,
  ): Promise<ResumoFolha> {
    const referencia = competenciaAnterior(hoje);
    const mesDoPrazo = anoMesDe(hoje);
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.empresaCliente.findMany({
        where: {
          escritorioId,
          vinculos: { some: { dataDesligamento: null } },
        },
        orderBy: { nome: 'asc' },
        take: limite + 1,
        select: {
          id: true,
          nome: true,
          competenciasFolha: {
            where: { ano: referencia.ano, mes: referencia.mes },
            select: { estado: true },
            take: 1,
          },
        },
      });
      const naoUteis = await diasNaoUteisDoEscritorio(tx, escritorioId, [
        primeiroDiaDoMes(mesDoPrazo),
      ]);
      const prazo = quintoDiaUtil(mesDoPrazo, naoUteis);
      return {
        empresas: linhas.slice(0, limite).map((linha) => {
          const estado =
            linha.competenciasFolha[0]?.estado ?? 'SEM_COMPETENCIA';
          return {
            empresaClienteId: linha.id,
            nome: linha.nome,
            ano: referencia.ano,
            mes: referencia.mes,
            estado,
            prazo,
            atrasada: folhaAtrasada(estado, hoje, prazo),
          };
        }),
        truncado: linhas.length > limite,
      };
    });
  }
}
