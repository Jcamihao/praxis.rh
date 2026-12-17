import { Injectable } from '@nestjs/common';
import { AsoService } from '../../../dp/aso.service';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem ASO_VENCENDO (plano fase 2, task 10): o vencimento efetivo do ASO periodico
// (derive do AsoService, com a postergacao ja aplicada) vence em ate 30 dias. A chave
// carrega a semeadora e a data: corrigenda ou nova ASO trocam a chave, e a pendencia
// antiga vira RESOLVIDA na reconciliacao. Vencida por descuido nao entra (violacao, nao
// pendencia); postergada entra com a causa no titulo porque o prazo mudou por motivo.
@Injectable()
export class FonteAsoVencendo implements FontePendencia {
  readonly origem = 'ASO_VENCENDO' as const;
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
      candidatos: coleta.vencendo.map((c) => ({
        chave: `ASOVENC:${c.asoSemeadoraId}:${c.venceEm}`,
        empresaClienteId: c.empresaClienteId,
        vinculoId: c.vinculoId,
        titulo: tituloDaPendencia(
          `ASO periodico vence em ${formatarData(c.venceEm)}${sufixo(c.causa)}`,
        ),
        venceEm: c.venceEm,
      })),
      completa: !coleta.truncado,
    };
  }
}

function sufixo(causa: 'FERIAS' | 'AFASTAMENTO' | null): string {
  if (causa === 'FERIAS') return ' (adiado de ferias)';
  if (causa === 'AFASTAMENTO') return ' (adiado de afastamento)';
  return '';
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
function formatarData(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
