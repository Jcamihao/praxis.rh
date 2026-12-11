import { Injectable } from '@nestjs/common';
import { diaCivil } from '../../../comum/datas';
import { proximoDiaUtil } from '../../../dp/regras/dia-util';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem CAT_PRAZO (plano fase 2, task 10): CAT ainda nao enviada tem prazo no 1º dia
// util apos a ocorrencia (regra da task 8, a mesma do dto). Enviar zera o filtro e a
// reconciliacao resolve; nao ha feriado cadastrado ainda, entao o conjunto e so seg-sex.
const LIMITE_CATS = 200;

@Injectable()
export class FonteCatPrazo implements FontePendencia {
  readonly origem = 'CAT_PRAZO' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const linhas = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'DP'))) return null;
      return tx.cat.findMany({
        where: { escritorioId, enviadoEm: null },
        orderBy: [{ ocorridoEm: 'asc' }, { id: 'asc' }],
        take: LIMITE_CATS + 1,
      });
    });
    if (linhas === null) return { candidatos: [], completa: true };
    const truncado = linhas.length > LIMITE_CATS;
    return {
      candidatos: linhas.slice(0, LIMITE_CATS).map((c) => {
        const prazo = proximoDiaUtil(diaCivil(c.ocorridoEm), []);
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
