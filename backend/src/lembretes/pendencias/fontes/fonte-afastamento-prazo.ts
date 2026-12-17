import { Injectable } from '@nestjs/common';
import { AfastamentosService } from '../../../dp/afastamentos.service';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem AFASTAMENTO_PRAZO (plano DP fase 1, task 4): o prazo vigente de um afastamento
// (motor puro do DP, linha da TabelaPrazoAfastamento) vence em ate 15 dias ou ja venceu.
// A chave carrega o codigo do prazo: mudar de regra (concessao -> somatorio) e outra
// pendencia, nao a mesma mudando de natureza. Sem o modulo DP ligado nao ha sugestao.
@Injectable()
export class FonteAfastamentoPrazo implements FontePendencia {
  readonly origem = 'AFASTAMENTO_PRAZO' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly afastamentos: AfastamentosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      return this.afastamentos.candidatosPrazo(tx, escritorioId);
    });
    if (coleta === null) return { candidatos: [], completa: true };
    return {
      candidatos: coleta.candidatos.map((c) => ({
        chave: `AFPR:${c.afastamentoId}:${c.prazo.codigo}`,
        empresaClienteId: c.empresaClienteId,
        vinculoId: c.vinculoId,
        titulo: tituloDaPendencia(
          `Prazo do afastamento (${c.prazo.descricao}) vence em ${formatarData(c.prazo.venceEm)}`,
        ),
        venceEm: c.prazo.venceEm,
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
