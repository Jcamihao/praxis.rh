import { Injectable } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo, somarDias } from '../../../comum/datas';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { tituloDaPendencia } from '../regras-pendencia';
import type { ColetaPendencia, FontePendencia } from '../tipos';

// Origem FOLHA_MESTRE_INCOMPLETO (item 16b do plano de conectores): vinculo ATIVO sem mestre de
// folha, ou com mestre sem vigencia salarial aberta (decisao D3). A chave e o id do vinculo: uma
// pendencia por vinculo; abrir o salario tira o candidato da coleta e o motor resolve. So roda com
// FOLHA ativa. O nome sai da Pessoa (dado de cadastro, nao cifrado); se a leitura nao vier, o
// titulo fica sem nome — a fonte nunca decifra dado cifrado aqui. Prazo: admissao + 5 dias,
// nunca no passado.
const LIMITE_VINCULOS = 200;
const DIAS_APOS_ADMISSAO = 5;

@Injectable()
export class FonteMestreIncompleto implements FontePendencia {
  readonly origem = 'FOLHA_MESTRE_INCOMPLETO' as const;
  readonly modulo = 'FOLHA' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const coleta = await this.tenant.run(escritorioId, async (tx) => {
      if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA')))
        return null;
      const hoje = hojeEmSaoPaulo(new Date());
      const vinculos = await tx.vinculo.findMany({
        where: {
          escritorioId,
          dataDesligamento: null,
          OR: [
            { mestreFolha: { is: null } },
            { mestreFolha: { salarios: { none: { ate: null } } } },
          ],
        },
        orderBy: { dataAdmissao: 'asc' },
        take: LIMITE_VINCULOS + 1,
        select: {
          id: true,
          empresaClienteId: true,
          pessoaId: true,
          dataAdmissao: true,
          pessoa: { select: { nome: true } },
        },
      });
      return {
        truncado: vinculos.length > LIMITE_VINCULOS,
        hoje,
        vinculos: vinculos.slice(0, LIMITE_VINCULOS),
      };
    });
    if (coleta === null) return { candidatos: [], completa: true };
    return {
      candidatos: coleta.vinculos.map((v) => {
        const prazo = somarDias(diaCivil(v.dataAdmissao), DIAS_APOS_ADMISSAO);
        return {
          chave: v.id,
          empresaClienteId: v.empresaClienteId,
          pessoaId: v.pessoaId,
          vinculoId: v.id,
          titulo: tituloDaPendencia(
            v.pessoa?.nome
              ? `Mestre de folha incompleto - ${v.pessoa.nome}`
              : 'Mestre de folha incompleto',
          ),
          // Clamp (D3): admissao antiga nao sugere prazo vencido.
          venceEm: prazo < coleta.hoje ? coleta.hoje : prazo,
        };
      }),
      completa: !coleta.truncado,
    };
  }
}
