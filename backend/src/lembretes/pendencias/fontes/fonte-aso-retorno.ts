import { Injectable } from '@nestjs/common';
import { AsoService } from '../../../dp/aso.service';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem ASO_RETORNO (plano fase 2, task 10): afastamento encerrado ha <= 30 dias pede ASO
// de retorno (derivacao fase 1, so especies que pedem retorno). A chave e o afastamento:
// registrar a ASO RETORNO faz a derivacao parar de apontar e a reconciliacao resolve.
@Injectable()
export class FonteAsoRetorno implements FontePendencia {
  readonly origem = 'ASO_RETORNO' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly aso: AsoService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      return this.aso.pendencias(tx, escritorioId);
    });
    if (coleta === null) return { candidatos: [], completa: true };
    return {
      candidatos: coleta.retorno.map((c) => ({
        chave: `ASORET:${c.afastamentoId}`,
        empresaClienteId: c.empresaClienteId,
        vinculoId: c.vinculoId,
        titulo: tituloDaPendencia(
          `Retorno de afastamento: agende ASO de retorno ate ${formatarData(c.retornoEm)}`,
        ),
        venceEm: c.retornoEm,
      })),
      completa: !coleta.truncado,
    };
  }
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
function formatarData(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
