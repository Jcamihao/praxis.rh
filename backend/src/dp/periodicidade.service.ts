import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import type { CriarOverridePeriodicidadeDto } from './dto-periodicidade';
import { RELOGIO, type Relogio } from './relogio';
import {
  periodicidadeAplicavel,
  type CodigoPeriodicidade,
  type LinhaPeriodicidade,
} from './regras/periodicidade';

type Tx = Prisma.TransactionClient;

export type OverrideDto = {
  id: string;
  empresaClienteId: string;
  codigo: CodigoPeriodicidade;
  vigenteDesde: string;
  assinadoPorId: string;
  assinadoEm: string;
};

// Override de periodicidade NR-7 por empresa (design fase 2, task 7): alteracao de regra com
// responsavel registrado e append-only — o grant do banco so deixa SELECT e INSERT; correcao e
// nova linha com outro vigenteDesde (a mais recente vigente manda, desempate por codigo).
@Injectable()
export class PeriodicidadeService {
  constructor(
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async criar(
    tx: Tx,
    ator: Ator,
    dto: CriarOverridePeriodicidadeDto,
  ): Promise<OverrideDto> {
    const { escritorioId } = ator;
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: dto.empresaClienteId, escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
    try {
      const criado = await tx.periodicidadeOverride.create({
        data: {
          id: randomUUID(),
          escritorioId,
          empresaClienteId: dto.empresaClienteId,
          codigo: dto.codigo,
          vigenteDesde: new Date(`${dto.vigenteDesde}T00:00:00Z`),
          assinadoPorId: ator.usuarioId,
        },
      });
      await this.auditoria.registrar(
        tx,
        ator,
        'CRIOU',
        'PeriodicidadeOverride',
        criado.id,
      );
      return this.paraDto(criado);
    } catch (erro: unknown) {
      if (
        erro instanceof Prisma.PrismaClientKnownRequestError &&
        erro.code === 'P2002'
      ) {
        throw new ConflictException('override ja existente');
      }
      throw erro;
    }
  }

  async listar(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string | undefined,
  ): Promise<{ itens: OverrideDto[] }> {
    const linhas = await tx.periodicidadeOverride.findMany({
      where: {
        escritorioId: ator.escritorioId,
        ...(empresaClienteId ? { empresaClienteId } : {}),
      },
      orderBy: [{ vigenteDesde: 'asc' }, { codigo: 'asc' }],
    });
    await this.auditoria.registrar(tx, ator, 'LEU', 'PeriodicidadeOverride');
    return { itens: linhas.map((l) => this.paraDto(l)) };
  }

  async aplicavel(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string,
  ): Promise<{
    aplicavel: LinhaPeriodicidade;
    overrides: OverrideDto[];
  }> {
    const { escritorioId } = ator;
    const hoje = hojeEmSaoPaulo(this.relogio());
    const [linhasTabela, overrides] = await Promise.all([
      tx.tabelaPeriodicidade.findMany({ orderBy: { codigo: 'asc' } }),
      tx.periodicidadeOverride.findMany({
        where: { escritorioId, empresaClienteId },
        orderBy: [{ vigenteDesde: 'asc' }, { codigo: 'asc' }],
      }),
    ]);
    const aplicavel = this.aplicavelDe(linhasTabela, overrides, hoje);
    await this.auditoria.registrar(tx, ator, 'LEU', 'PeriodicidadeOverride');
    return { aplicavel, overrides: overrides.map((l) => this.paraDto(l)) };
  }

  private aplicavelDe(
    linhasTabela: { codigo: string; mesesValidade: number }[],
    overrides: { codigo: string; vigenteDesde: Date }[],
    hoje: string,
  ): LinhaPeriodicidade {
    const aplicavel = periodicidadeAplicavel(
      linhasTabela.map((l) => ({
        codigo: l.codigo as CodigoPeriodicidade,
        mesesValidade: l.mesesValidade,
      })),
      overrides.map((o) => ({
        codigo: o.codigo as CodigoPeriodicidade,
        vigenteDesde: diaCivil(o.vigenteDesde),
      })),
      hoje,
    );
    if (!aplicavel) {
      throw new Error('tabela de periodicidade sem linha aplicavel');
    }
    return aplicavel;
  }

  private paraDto(linha: {
    id: string;
    empresaClienteId: string;
    codigo: string;
    vigenteDesde: Date;
    assinadoPorId: string;
    assinadoEm: Date;
  }): OverrideDto {
    return {
      id: linha.id,
      empresaClienteId: linha.empresaClienteId,
      codigo: linha.codigo as CodigoPeriodicidade,
      vigenteDesde: diaCivil(linha.vigenteDesde),
      assinadoPorId: linha.assinadoPorId,
      assinadoEm: linha.assinadoEm.toISOString(),
    };
  }
}
