import { Inject, Injectable } from '@nestjs/common';
import { hojeEmSaoPaulo } from '../../../comum/datas';
import { ResumoFolhaService } from '../../../folha/resumo-folha.service';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from '../../relogio';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem FOLHA_ATRASADA: uma pendencia por empresa com a competencia do mes anterior atrasada
// (regra em folha/regras/prazo-folha.ts). Fechar a competencia tira o candidato da coleta e o
// motor resolve. So roda com FOLHA ativa. Teto de empresas: se a lista foi cortada, a coleta
// fica incompleta e o motor nao resolve nada da origem.
const LIMITE_EMPRESAS = 200;

@Injectable()
export class FonteFolhaAtrasada implements FontePendencia {
  readonly origem = 'FOLHA_ATRASADA' as const;
  readonly modulo = 'FOLHA' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly resumoFolha: ResumoFolhaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const ligada = await this.tenant.run(escritorioId, (tx) =>
      this.modulos.estaAtivo(tx, escritorioId, 'FOLHA'),
    );
    if (!ligada) return { candidatos: [], completa: true };
    const resumo = await this.resumoFolha.resumoPorEmpresa(
      escritorioId,
      hojeEmSaoPaulo(this.relogio()),
      LIMITE_EMPRESAS,
    );
    return {
      candidatos: resumo.empresas
        .filter((empresa) => empresa.atrasada)
        .map((empresa) => {
          const mes = String(empresa.mes).padStart(2, '0');
          return {
            chave: `FOLHAATR:${empresa.empresaClienteId}:${empresa.ano}-${mes}`,
            empresaClienteId: empresa.empresaClienteId,
            titulo: tituloDaPendencia(
              `Folha ${mes}/${empresa.ano} atrasada - ${empresa.nome}`,
            ),
            venceEm: empresa.prazo,
          };
        }),
      completa: !resumo.truncado,
    };
  }
}
