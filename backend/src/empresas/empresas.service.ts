import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { validarCnpj } from '../comum/documentos-br';
import { ModelosService } from '../modelos/modelos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CriarEmpresaDto, EmpresaDetalheDto, EmpresaDto } from './dto';
import type { RegimeTributario } from './perfil-contabil.regras';

const SELECAO = { id: true, nome: true, cnpj: true, criadoEm: true } as const;
const SELECAO_DETALHE = {
  ...SELECAO,
  regimeTributario: true,
  grauRisco: true,
  fap: true,
  convencaoPadraoId: true,
} as const;
const CODIGO_UNICO_VIOLADO = 'P2002';

type LinhaEmpresa = { id: string; nome: string; cnpj: string; criadoEm: Date };
type LinhaDetalhe = LinhaEmpresa & {
  regimeTributario: string | null;
  grauRisco: number | null;
  fap: Prisma.Decimal | null;
  convencaoPadraoId: string | null;
};

function paraDto(linha: LinhaEmpresa): EmpresaDto {
  return {
    id: linha.id,
    nome: linha.nome,
    cnpj: linha.cnpj,
    criadoEm: linha.criadoEm.toISOString(),
  };
}

function paraDetalhe(linha: LinhaDetalhe): EmpresaDetalheDto {
  return {
    ...paraDto(linha),
    perfilContabil: {
      regimeTributario: linha.regimeTributario as RegimeTributario | null,
      grauRisco: linha.grauRisco,
      fap: linha.fap?.toFixed(4) ?? null,
      convencaoPadraoId: linha.convencaoPadraoId,
    },
  };
}

function cnpjRepetido(erro: unknown): boolean {
  return (
    erro instanceof Prisma.PrismaClientKnownRequestError &&
    erro.code === CODIGO_UNICO_VIOLADO
  );
}

@Injectable()
export class EmpresasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly modelos: ModelosService,
  ) {}

  // Empresa, modelo padrao e auditoria na mesma transacao: sem um, nao existe nenhum.
  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarEmpresaDto,
  ): Promise<EmpresaDto> {
    const cnpj = validarCnpj(dto.cnpj);
    try {
      return await this.tenant.run(
        escritorioId,
        async (tx) => {
          const empresa = await tx.empresaCliente.create({
            data: { escritorioId, nome: dto.nome, cnpj },
            select: SELECAO,
          });
          await this.modelos.criarPadrao(tx, escritorioId, empresa.id);
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CRIOU',
            'EmpresaCliente',
            empresa.id,
          );
          return paraDto(empresa);
        },
        { usuarioId },
      );
    } catch (erro) {
      if (cnpjRepetido(erro)) throw new ConflictException('cnpj ja cadastrado');
      throw erro;
    }
  }

  listar(
    escritorioId: string,
    consulta: { limite: number; pagina: number },
  ): Promise<{ itens: EmpresaDto[]; total: number }> {
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.empresaCliente.findMany({
        where: { escritorioId },
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        skip: (consulta.pagina - 1) * consulta.limite,
        take: consulta.limite,
        select: SELECAO,
      });
      const total = await tx.empresaCliente.count({ where: { escritorioId } });
      return { itens: linhas.map(paraDto), total };
    });
  }

  obter(escritorioId: string, id: string): Promise<EmpresaDetalheDto> {
    return this.tenant.run(escritorioId, async (tx) => {
      const linha = await tx.empresaCliente.findFirst({
        where: { id, escritorioId },
        select: SELECAO_DETALHE,
      });
      if (!linha) throw new NotFoundException('nao encontrado');
      return paraDetalhe(linha);
    });
  }
}
