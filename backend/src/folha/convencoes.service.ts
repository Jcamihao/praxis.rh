import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  ConvencaoSnapshot,
  ErroParametros,
  validarParametros,
} from './regras/convencao';
import {
  AtualizarConvencaoDto,
  ConvencaoDto,
  CriarConvencaoDto,
} from './convencoes-dto';

// Convencoes coletivas (design, secao de convencoes): o que entra e o que o motor LE via
// confrontar(). Regras deste service:
// - PUT/POST validam os parametros fechado (chave desconhecida = 422) e bloqueiam sobreposicao
//   de periodo na mesma empresa (o resolver precisa de resposta unica).
// - DELETE nao existe por rota: a vigencia se encerra com `ate` (historico auditavel).
// - O resolver roda DENTRO da transacao do consumidor (motor), fail-closed.
type Tx = Prisma.TransactionClient;
type Competencia = { ano: number; mes: number };

export type ConvencaoPublica = ConvencaoSnapshot & {
  empresaClienteId: string;
  arquivoId: string | null;
};

function dia(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function margens(c: Competencia): { primeiroDia: Date; ultimoDia: Date } {
  return {
    primeiroDia: new Date(Date.UTC(c.ano, c.mes - 1, 1)),
    ultimoDia: new Date(Date.UTC(c.ano, c.mes, 0)),
  };
}

// Sobreposicao com [de, ate ?? aberto] dado o periodo [inicio, fim].
const sobreposicao = (inicio: Date, fim: Date) => ({
  de: { lte: fim },
  OR: [{ ate: null }, { ate: { gte: inicio } }],
});

@Injectable()
export class ConvencoesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(
    escritorioId: string,
    usuarioId: string,
    empresaClienteId?: string,
  ): Promise<ConvencaoPublica[]> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.convencaoFolha.findMany({
          where: {
            escritorioId,
            ...(empresaClienteId ? { empresaClienteId } : {}),
          },
          orderBy: { de: 'desc' },
        });
        return linhas.map((l) => this.publica(l));
      },
      { usuarioId },
    );
  }

  async obter(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<ConvencaoPublica> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linha = await tx.convencaoFolha.findFirst({
          where: { id, escritorioId },
        });
        if (!linha) throw new NotFoundException('convencao nao encontrada');
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'LEU',
          'ConvencaoFolha',
          linha.id,
        );
        return this.publica(linha);
      },
      { usuarioId },
    );
  }

  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarConvencaoDto,
  ): Promise<ConvencaoPublica> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const empresa = await tx.empresaCliente.findFirst({
          where: { id: dto.empresaClienteId, escritorioId },
          select: { id: true },
        });
        if (!empresa) throw new NotFoundException('empresa nao encontrada');
        const { de, ate } = this.validarPeriodo(dto);
        const parametros = this.validarParametros(dto.parametros);
        await this.semSobreposicao(
          tx,
          escritorioId,
          dto.empresaClienteId,
          de,
          ate,
        );
        const linha = await tx.convencaoFolha.create({
          data: {
            id: randomUUID(),
            escritorioId,
            empresaClienteId: dto.empresaClienteId,
            nome: dto.nome,
            de,
            ate,
            parametros,
            arquivoId: dto.arquivoId ?? null,
          },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'ConvencaoFolha',
          linha.id,
        );
        return this.publica(linha);
      },
      { usuarioId },
    );
  }

  async atualizar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: AtualizarConvencaoDto,
  ): Promise<ConvencaoPublica> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const existente = await tx.convencaoFolha.findFirst({
          where: { id, escritorioId },
        });
        if (!existente) throw new NotFoundException('convencao nao encontrada');
        const { de, ate } = this.validarPeriodo(dto);
        const parametros = this.validarParametros(dto.parametros);
        await this.semSobreposicao(
          tx,
          escritorioId,
          existente.empresaClienteId,
          de,
          ate,
          id,
        );
        const linha = await tx.convencaoFolha.update({
          where: { id: existente.id },
          data: {
            nome: dto.nome,
            de,
            ate,
            parametros,
            arquivoId: dto.arquivoId ?? null,
            atualizadoEm: new Date(),
          },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'ConvencaoFolha',
          linha.id,
        );
        return this.publica(linha);
      },
      { usuarioId },
    );
  }

  // Porta do motor: a convencao que vale para o mestre na competencia, ou null.
  // Mestre com convenio explicita fora da vigencia da competencia = 422 (lote bloqueado:
  // calculo com convenio errado é pior que lote parado).
  async resolver(
    tx: Tx,
    escritorioId: string,
    mestreId: string,
    competencia: Competencia,
  ): Promise<ConvencaoSnapshot | null> {
    const mestre = await tx.mestreFolha.findFirst({
      where: { id: mestreId, escritorioId },
      select: {
        convencaoFolhaId: true,
        vinculo: { select: { empresaClienteId: true } },
      },
    });
    if (!mestre) throw new NotFoundException('mestre nao encontrado');
    const { primeiroDia, ultimoDia } = margens(competencia);
    if (mestre.convencaoFolhaId) {
      const linha = await tx.convencaoFolha.findFirst({
        where: { id: mestre.convencaoFolhaId, escritorioId },
      });
      if (!linha)
        throw new UnprocessableEntityException(
          'convencao do mestre nao encontrada',
        );
      if (
        linha.de > ultimoDia ||
        (linha.ate !== null && linha.ate < primeiroDia)
      ) {
        throw new UnprocessableEntityException(
          'convencao do mestre fora da competencia',
        );
      }
      return this.snapshot(linha);
    }
    const candidatas = await tx.convencaoFolha.findMany({
      where: {
        escritorioId,
        empresaClienteId: mestre.vinculo.empresaClienteId,
        ...sobreposicao(primeiroDia, ultimoDia),
      },
      orderBy: { de: 'desc' },
    });
    if (candidatas.length === 0) return null;
    if (candidatas.length > 1) {
      throw new UnprocessableEntityException(
        'convencoes sobrepostas para a competencia',
      );
    }
    return this.snapshot(candidatas[0]);
  }

  private validarPeriodo(dto: ConvencaoDto): { de: Date; ate: Date | null } {
    const de = dia(dto.de);
    const ate = dto.ate ? dia(dto.ate) : null;
    if (ate !== null && ate < de) {
      throw new UnprocessableEntityException('periodo invalido');
    }
    return { de, ate };
  }

  private validarParametros(bruto: unknown): Record<string, number> {
    try {
      return validarParametros(bruto);
    } catch (e) {
      if (e instanceof ErroParametros) {
        throw new UnprocessableEntityException(e.message);
      }
      throw e;
    }
  }

  private async semSobreposicao(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    de: Date,
    ate: Date | null,
    ignorarId?: string,
  ): Promise<void> {
    const conflito = await tx.convencaoFolha.findFirst({
      where: {
        escritorioId,
        empresaClienteId,
        ...(ignorarId ? { id: { not: ignorarId } } : {}),
        ...sobreposicao(de, ate ?? new Date('9999-12-31T00:00:00Z')),
      },
      select: { id: true },
    });
    if (conflito) {
      throw new UnprocessableEntityException(
        'convencoes com periodo sobreposto',
      );
    }
  }

  // Revalidado na saida: se alguem (dono/migracao) meter chave estranha no Json, o motor nao ve.
  private publica(linha: {
    id: string;
    empresaClienteId: string;
    nome: string;
    de: Date;
    ate: Date | null;
    parametros: Prisma.JsonValue;
    arquivoId: string | null;
  }): ConvencaoPublica {
    return {
      ...this.snapshot(linha),
      empresaClienteId: linha.empresaClienteId,
      arquivoId: linha.arquivoId,
    };
  }

  private snapshot(linha: {
    id: string;
    nome: string;
    de: Date;
    ate: Date | null;
    parametros: Prisma.JsonValue;
  }): ConvencaoSnapshot {
    return {
      id: linha.id,
      nome: linha.nome,
      de: diaCivil(linha.de),
      ate: linha.ate ? diaCivil(linha.ate) : null,
      parametros: this.validarParametros(linha.parametros),
    };
  }
}
