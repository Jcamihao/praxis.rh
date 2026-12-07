import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginacaoDto } from '../comum/paginacao';
import { PessoasService } from '../pessoas/pessoas.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';

@Injectable()
export class LembretesEnviadosService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly pessoas: PessoasService,
  ) {}

  listar(escritorioId: string, consulta: PaginacaoDto) {
    const desde = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return this.tenant.run(escritorioId, async (tx) => {
      const [linhas, total] = await Promise.all([
        tx.lembreteAdmissaoEnviado.findMany({
          where: { escritorioId, enviadoEm: { gte: desde } },
          orderBy: [{ enviadoEm: 'desc' }, { id: 'desc' }],
          skip: (consulta.pagina - 1) * consulta.limite,
          take: consulta.limite,
          select: {
            id: true,
            admissaoId: true,
            descricao: true,
            canal: true,
            resultado: true,
            motivo: true,
            enviadoEm: true,
            admissao: {
              select: { pessoaId: true, empresa: { select: { nome: true } } },
            },
          },
        }),
        tx.lembreteAdmissaoEnviado.count({
          where: { escritorioId, enviadoEm: { gte: desde } },
        }),
      ]);
      const nomes = await this.pessoas.lerNomes(
        tx,
        escritorioId,
        linhas.map((item) => item.admissao.pessoaId),
      );
      return {
        itens: linhas.map((item) => {
          const pessoaNome = nomes.get(item.admissao.pessoaId);
          if (pessoaNome === undefined)
            throw new NotFoundException('nao encontrado');
          return {
            id: item.id,
            admissaoId: item.admissaoId,
            pessoaNome,
            empresaNome: item.admissao.empresa.nome,
            descricao: item.descricao,
            canal: item.canal,
            resultado: item.resultado,
            motivo: item.motivo,
            enviadoEm: item.enviadoEm.toISOString(),
          };
        }),
        total,
      };
    });
  }
}
