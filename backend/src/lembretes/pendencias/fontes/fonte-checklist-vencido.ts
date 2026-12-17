import { Injectable } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo } from '../../../comum/datas';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem CHECKLIST_PASSO_VENCIDO (plano DP fase 1, task 7): passo de checklist sem conclusao
// com data-alvo em dia anterior a hoje. A chave carrega o id do passo: a mesma linha do
// checklist nunca gera duas pendencias; concluir o passo tira o candidato da coleta e o motor
// resolve; reabrir o passo devolve o candidato e o motor reabre a RESOLVIDA (desenho do 18).
// A coleta NAO sincroniza checklist — quem instancia e a rota de trabalho (task 6). Fonte com
// efeito de escrita na rota de sugestoes daria a uma listagem de lembretes o poder de criar
// registros de outro modulo. So os passos ja instanciados geram pendencia.
const LIMITE_PASSOS = 200;

@Injectable()
export class FonteChecklistVencido implements FontePendencia {
  readonly origem = 'CHECKLIST_PASSO_VENCIDO' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      const hoje = hojeEmSaoPaulo(new Date());
      const passos = await tx.checklistPasso.findMany({
        where: {
          escritorioId,
          feitoEm: null,
          alvoEm: { lt: new Date(`${hoje}T00:00:00Z`) },
        },
        orderBy: { alvoEm: 'asc' },
        take: LIMITE_PASSOS + 1,
        select: {
          id: true,
          codigo: true,
          titulo: true,
          alvoEm: true,
          checklist: { select: { empresaClienteId: true } },
        },
      });
      return {
        truncado: passos.length > LIMITE_PASSOS,
        passos: passos.slice(0, LIMITE_PASSOS),
      };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    return {
      candidatos: coleta.passos.map((p) => ({
        chave: `CHECKLISTPASSO:${p.id}`,
        empresaClienteId: p.checklist.empresaClienteId,
        titulo: tituloDaPendencia(
          `Passo do checklist (${p.titulo}) vencido em ${formatarData(diaCivil(p.alvoEm))}`,
        ),
        venceEm: diaCivil(p.alvoEm),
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
