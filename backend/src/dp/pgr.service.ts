import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  AssinaturaService,
  type AssinaturaDto,
  type SituacaoAssinatura,
} from './assinatura.service';
import {
  GRAUS_RISCO,
  cifrarAgentes,
  decifrarAgentes,
  type GrauRisco,
} from './campos-pgr';
import type { AtualizarPgrDto, CriarPgrDto } from './dto-pgr';
import { contemConteudoClinico } from './regras/conteudo-clinico';

type Tx = Prisma.TransactionClient;

export type PgrDto = {
  id: string;
  empresaClienteId: string;
  cargo: string | null;
  risco: GrauRisco;
  agentes: string;
  atualizadoEm: string;
};

type LinhaPgr = Prisma.PgrResumoGetPayload<object>;

// O que a assinatura cobre. `atualizadoEm` fica de fora: muda a cada edicao, e o que vale e o
// conteudo (editar e depois assinar de novo gera outra assinatura).
function camposAssinaveisDoPgr(pgr: PgrDto) {
  return {
    empresaClienteId: pgr.empresaClienteId,
    cargo: pgr.cargo,
    risco: pgr.risco,
    agentes: pgr.agentes,
  };
}

// PGR resumido por empresa/funcao (design fase 2, task 9): agentes cifrados no banco, sem
// DELETE — corrigir e UPDATE (o grant so deixa risco/agentes/quem/quando).
@Injectable()
export class PgrService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    private readonly assinaturas: AssinaturaService,
  ) {}

  async assinar(
    tx: Tx,
    ator: Ator,
    id: string,
    hashEsperado: string,
  ): Promise<AssinaturaDto> {
    const pgr = await this.obterParaAssinatura(tx, ator, id);
    const assinatura = await this.assinaturas.assinar(
      tx,
      ator,
      'PGR',
      id,
      camposAssinaveisDoPgr(pgr),
      hashEsperado,
    );
    return assinatura;
  }

  async assinatura(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<SituacaoAssinatura> {
    const pgr = await this.obterParaAssinatura(tx, ator, id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'PgrResumo');
    return this.assinaturas.situacao(
      tx,
      ator.escritorioId,
      'PGR',
      id,
      camposAssinaveisDoPgr(pgr),
    );
  }

  private async obterParaAssinatura(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<PgrDto> {
    const linha = await tx.pgrResumo.findFirst({
      where: { id, escritorioId: ator.escritorioId },
    });
    if (!linha) throw new NotFoundException('pgr nao encontrado');
    return this.paraResposta(ator.escritorioId, linha);
  }

  async criar(tx: Tx, ator: Ator, dto: CriarPgrDto): Promise<PgrDto> {
    const { escritorioId } = ator;
    if (contemConteudoClinico(dto.agentes)) {
      throw new BadRequestException('agentes com conteudo clinico');
    }
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: dto.empresaClienteId, escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
    const id = randomUUID();
    await tx.pgrResumo.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: dto.empresaClienteId,
        cargo: dto.cargo ?? null,
        risco: dto.risco,
        agentesCifrada: cifrarAgentes(
          this.criptografia,
          escritorioId,
          id,
          dto.agentes,
        ),
        atualizadoPorId: ator.usuarioId,
      },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'PgrResumo', id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'PgrResumo');
    const linha = await tx.pgrResumo.findUniqueOrThrow({ where: { id } });
    return this.paraResposta(escritorioId, linha);
  }

  async atualizar(
    tx: Tx,
    ator: Ator,
    id: string,
    dto: AtualizarPgrDto,
  ): Promise<PgrDto> {
    const { escritorioId } = ator;
    if (dto.agentes !== undefined && contemConteudoClinico(dto.agentes)) {
      throw new BadRequestException('agentes com conteudo clinico');
    }
    const existente = await tx.pgrResumo.findFirst({
      where: { id, escritorioId },
      select: { id: true },
    });
    if (!existente) throw new NotFoundException('pgr nao encontrado');
    const linha = await tx.pgrResumo.update({
      where: { id },
      data: {
        ...(dto.risco !== undefined ? { risco: dto.risco } : {}),
        ...(dto.agentes !== undefined
          ? {
              agentesCifrada: cifrarAgentes(
                this.criptografia,
                escritorioId,
                id,
                dto.agentes,
              ),
            }
          : {}),
        atualizadoPorId: ator.usuarioId,
        atualizadoEm: new Date(),
      },
    });
    await this.auditoria.registrar(tx, ator, 'ALTEROU', 'PgrResumo', id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'PgrResumo');
    return this.paraResposta(escritorioId, linha);
  }

  async listar(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string | undefined,
  ): Promise<{ itens: PgrDto[]; ilegiveis: number }> {
    const { escritorioId } = ator;
    const linhas = await tx.pgrResumo.findMany({
      where: {
        escritorioId,
        ...(empresaClienteId ? { empresaClienteId } : {}),
      },
      orderBy: [{ cargo: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    const itens: PgrDto[] = [];
    let ilegiveis = 0;
    for (const linha of linhas) {
      try {
        itens.push(this.paraResposta(escritorioId, linha));
      } catch {
        ilegiveis += 1;
      }
    }
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'PgrResumo');
    }
    return { itens, ilegiveis };
  }

  private paraResposta(escritorioId: string, linha: LinhaPgr): PgrDto {
    const risco = linha.risco as GrauRisco;
    if (!GRAUS_RISCO.includes(risco)) {
      throw new Error('risco fora da lista');
    }
    return {
      id: linha.id,
      empresaClienteId: linha.empresaClienteId,
      cargo: linha.cargo,
      risco,
      agentes: decifrarAgentes(
        this.criptografia,
        escritorioId,
        linha.id,
        linha.agentesCifrada,
      ),
      atualizadoEm: linha.atualizadoEm.toISOString(),
    };
  }
}
