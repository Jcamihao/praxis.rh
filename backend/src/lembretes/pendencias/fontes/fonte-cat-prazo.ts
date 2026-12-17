import { Injectable } from '@nestjs/common';
import { diaCivil } from '../../../comum/datas';
import { diasNaoUteisDoEscritorio } from '../../../dp/dias-nao-uteis';
import { prazoEnvioCat } from '../../../dp/regras/prazo-cat';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem CAT_PRAZO (plano fase 2, task 10): CAT ainda nao enviada tem prazo no 1º dia
// util apos a ocorrencia (regra da task 8, a mesma do dto): sem fim de semana, feriado
// nacional nem dia nao util do escritorio. Enviar zera o filtro e a reconciliacao resolve.
const LIMITE_CATS = 200;

@Injectable()
export class FonteCatPrazo implements FontePendencia {
  readonly origem = 'CAT_PRAZO' as const;
  readonly modulo = 'DP' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      const cats = await tx.cat.findMany({
        where: { escritorioId, enviadoEm: null },
        orderBy: [{ ocorridoEm: 'asc' }, { id: 'asc' }],
        take: LIMITE_CATS + 1,
      });
      const diasNaoUteis = await diasNaoUteisDoEscritorio(
        tx,
        escritorioId,
        cats.map((c) => diaCivil(c.ocorridoEm)),
      );
      return { cats, diasNaoUteis };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    const { cats: linhas, diasNaoUteis } = coleta;
    const truncado = linhas.length > LIMITE_CATS;
    return {
      candidatos: linhas.slice(0, LIMITE_CATS).map((c) => {
        const prazo = prazoEnvioCat(diaCivil(c.ocorridoEm), diasNaoUteis);
        return {
          chave: `CATPRAZO:${c.id}`,
          empresaClienteId: c.empresaClienteId,
          vinculoId: c.vinculoId,
          titulo: tituloDaPendencia(`CAT a enviar ate ${formatarData(prazo)}`),
          venceEm: prazo,
        };
      }),
      completa: !truncado,
    };
  }
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
function formatarData(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
