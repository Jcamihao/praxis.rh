import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { diaCivilValido, diaComoData } from '../pessoas/regras';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { aadDaObservacao } from './campos';
import {
  AtualizarAusenciaDto,
  CriarAusenciaDto,
  ListarAusenciasDto,
  CalendarioDto,
} from './dto';
import {
  ausenciaParaDto,
  AusenciaDto,
  LinhaAusencia,
  SELECAO_AUSENCIA,
} from './ausencia-dto';
import {
  exigirPeriodo,
  observacaoValida,
  situacaoInicial,
  TipoAusencia,
  validarAusencia,
  VinculoDatas,
} from './regras';
import { type Relogio, RELOGIO } from './relogio';

type Tx = Prisma.TransactionClient;
type Ator = { escritorioId: string; usuarioId: string };

export type CalendarioDeAusencias = {
  dias: { data: string; ausentes: number }[];
  itens: AusenciaDto[];
};

const LIMITE_LISTA = 200;
const pad2 = (n: number) => String(n).padStart(2, '0');

// Trava o vinculo (SELECT ... FOR UPDATE): duas ausencias do mesmo vinculo rodam em serie.
// Sem isso, duas transacoes veem a agenda livre e as duas gravam periodos que se cruzam.
// Vinculo de outro escritorio = 404 generico (a RLS ja esconde a linha).
async function travarVinculo(
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
): Promise<VinculoDatas> {
  const [linha] = await tx.$queryRaw<
    { dataAdmissao: Date; dataDesligamento: Date | null }[]
  >`SELECT "dataAdmissao", "dataDesligamento" FROM "Vinculo"
    WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId} FOR UPDATE`;
  if (!linha) throw new NotFoundException('nao encontrado');
  return {
    dataAdmissao: diaCivil(linha.dataAdmissao),
    dataDesligamento: linha.dataDesligamento
      ? diaCivil(linha.dataDesligamento)
      : null,
  };
}

// Ausencias NAO canceladas do vinculo: a base da regra de sobreposicao e de fracionamento.
async function ausenciasAtivas(
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
) {
  const linhas = await tx.ausencia.findMany({
    where: { escritorioId, vinculoId, situacao: { not: 'CANCELADA' } },
    select: { id: true, tipo: true, inicio: true, fim: true },
  });
  return linhas.map((l) => ({
    id: l.id,
    tipo: l.tipo as TipoAusencia,
    inicio: diaCivil(l.inicio),
    fim: diaCivil(l.fim),
  }));
}

// Quem chama define o escritorio e o usuario (vindos do token). Nunca mensagem com observacao.
@Injectable()
export class AusenciasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarAusenciaDto,
  ): Promise<AusenciaDto> {
    const inicio = diaCivilValido(dto.inicio, 'inicio');
    const fim = diaCivilValido(dto.fim, 'fim');
    exigirPeriodo(inicio, fim);
    const observacao = observacaoValida(dto.observacao);
    const id = randomUUID();
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const vinculo = await travarVinculo(tx, escritorioId, dto.vinculoId);
        validarAusencia(
          { tipo: dto.tipo, inicio, fim },
          vinculo,
          agora,
          await ausenciasAtivas(tx, escritorioId, dto.vinculoId),
        );
        const criada = await tx.ausencia.create({
          data: {
            id,
            escritorioId,
            vinculoId: dto.vinculoId,
            tipo: dto.tipo,
            inicio: diaComoData(inicio),
            fim: diaComoData(fim),
            situacao: situacaoInicial(dto.tipo),
            observacao:
              observacao === null
                ? null
                : this.cifrar(escritorioId, id, observacao),
            criadoPorId: usuarioId,
          },
          select: SELECAO_AUSENCIA,
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'Ausencia',
          id,
        );
        return this.paraDto(escritorioId, criada);
      },
      { usuarioId },
    );
  }

  // Filtros: vinculo, tipo, situacao e janela [de, ate] (ausencia que cruza a janela). Teto de 200.
  async listar(
    escritorioId: string,
    usuarioId: string,
    consulta: ListarAusenciasDto,
  ): Promise<{ itens: AusenciaDto[] }> {
    const de =
      consulta.de === undefined ? undefined : diaCivilValido(consulta.de, 'de');
    const ate =
      consulta.ate === undefined
        ? undefined
        : diaCivilValido(consulta.ate, 'ate');
    if (de !== undefined && ate !== undefined && ate < de) {
      throw new BadRequestException('ate anterior ao de');
    }
    const where: Prisma.AusenciaWhereInput = { escritorioId };
    if (consulta.vinculoId !== undefined) where.vinculoId = consulta.vinculoId;
    if (consulta.tipo !== undefined) where.tipo = consulta.tipo;
    if (consulta.situacao !== undefined) where.situacao = consulta.situacao;
    if (de !== undefined) where.fim = { gte: diaComoData(de) };
    if (ate !== undefined) where.inicio = { lte: diaComoData(ate) };
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.ausencia.findMany({
          where,
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          take: LIMITE_LISTA,
          select: SELECAO_AUSENCIA,
        });
        const itens = linhas.map((l) => this.paraDto(escritorioId, l));
        await this.auditarLeitura(tx, { escritorioId, usuarioId }, itens);
        return { itens };
      },
      { usuarioId },
    );
  }

  // Calendario do mes (AAAA-MM): contagem de ausentes por dia (so ids, sem nome) e ate 200 itens.
  // Canceladas ficam de fora.
  async calendario(
    escritorioId: string,
    usuarioId: string,
    consulta: CalendarioDto,
  ): Promise<CalendarioDeAusencias> {
    const [ano, mes] = consulta.mes.split('-').map(Number);
    const primeiro = `${ano}-${pad2(mes)}-01`;
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const ultimo = `${ano}-${pad2(mes)}-${pad2(ultimoDia)}`;
    const where: Prisma.AusenciaWhereInput = {
      escritorioId,
      situacao: { not: 'CANCELADA' },
      inicio: { lte: diaComoData(ultimo) },
      fim: { gte: diaComoData(primeiro) },
    };
    if (consulta.empresaClienteId !== undefined) {
      where.vinculo = { empresaClienteId: consulta.empresaClienteId };
    }
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.ausencia.findMany({
          where,
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          select: SELECAO_AUSENCIA,
        });
        const dias = Array.from({ length: ultimoDia }, (_, i) => {
          const data = `${ano}-${pad2(mes)}-${pad2(i + 1)}`;
          const ausentes = linhas.filter(
            (l) => diaCivil(l.inicio) <= data && diaCivil(l.fim) >= data,
          ).length;
          return { data, ausentes };
        });
        const itens = linhas
          .slice(0, LIMITE_LISTA)
          .map((l) => this.paraDto(escritorioId, l));
        await this.auditarLeitura(tx, { escritorioId, usuarioId }, itens);
        return { dias, itens };
      },
      { usuarioId },
    );
  }

  // Corpo vazio = 400. Ausencia cancelada nao muda (409). Trocar datas revalida tudo sob o lock.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: AtualizarAusenciaDto,
  ): Promise<AusenciaDto> {
    if (
      dto.inicio === undefined &&
      dto.fim === undefined &&
      dto.observacao === undefined
    ) {
      throw new BadRequestException('nada para alterar');
    }
    const inicioNovo =
      dto.inicio === undefined
        ? undefined
        : diaCivilValido(dto.inicio, 'inicio');
    const fimNovo =
      dto.fim === undefined ? undefined : diaCivilValido(dto.fim, 'fim');
    const observacao =
      dto.observacao === undefined
        ? undefined
        : observacaoValida(dto.observacao);
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const previa = await this.exigirAusencia(tx, escritorioId, id);
        const vinculo = await travarVinculo(tx, escritorioId, previa.vinculoId);
        // Relida depois do lock: outra transacao pode ter cancelado ou alterado enquanto esperava.
        const atual = await this.exigirAusencia(tx, escritorioId, id);
        if (atual.situacao === 'CANCELADA') {
          throw new ConflictException(
            'ausencia cancelada nao pode ser alterada',
          );
        }
        const inicio = inicioNovo ?? diaCivil(atual.inicio);
        const fim = fimNovo ?? diaCivil(atual.fim);
        if (inicioNovo !== undefined || fimNovo !== undefined) {
          validarAusencia(
            { id, tipo: atual.tipo as TipoAusencia, inicio, fim },
            vinculo,
            agora,
            await ausenciasAtivas(tx, escritorioId, atual.vinculoId),
          );
        }
        const dados: Prisma.AusenciaUpdateManyMutationInput = {};
        if (inicioNovo !== undefined) dados.inicio = diaComoData(inicioNovo);
        if (fimNovo !== undefined) dados.fim = diaComoData(fimNovo);
        if (observacao !== undefined) {
          dados.observacao =
            observacao === null
              ? null
              : this.cifrar(escritorioId, id, observacao);
        }
        const { count } = await tx.ausencia.updateMany({
          where: { id, escritorioId, situacao: { not: 'CANCELADA' } },
          data: dados,
        });
        if (count !== 1) {
          throw new ConflictException(
            'ausencia cancelada nao pode ser alterada',
          );
        }
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'Ausencia',
          id,
        );
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  // PREVISTA vira REGISTRADA. Ja registrada = devolve como esta (idempotente). Cancelada = 409.
  registrar(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<AusenciaDto> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const atual = await this.exigirAusencia(tx, escritorioId, id);
        if (atual.situacao === 'CANCELADA') {
          throw new ConflictException(
            'ausencia cancelada nao pode ser registrada',
          );
        }
        if (atual.situacao === 'PREVISTA') {
          const { count } = await tx.ausencia.updateMany({
            where: { id, escritorioId, situacao: 'PREVISTA' },
            data: { situacao: 'REGISTRADA' },
          });
          if (count === 1) {
            await this.auditoria.registrar(
              tx,
              { escritorioId, usuarioId },
              'REGISTROU',
              'Ausencia',
              id,
            );
          }
        }
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  // Nunca apaga: marca CANCELADA e guarda canceladoEm. Idempotente.
  cancelar(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<AusenciaDto> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const atual = await this.exigirAusencia(tx, escritorioId, id);
        if (atual.situacao !== 'CANCELADA') {
          const { count } = await tx.ausencia.updateMany({
            where: { id, escritorioId, situacao: { not: 'CANCELADA' } },
            data: { situacao: 'CANCELADA', canceladoEm: agora },
          });
          if (count === 1) {
            await this.auditoria.registrar(
              tx,
              { escritorioId, usuarioId },
              'CANCELOU',
              'Ausencia',
              id,
            );
          }
        }
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  private async exigirAusencia(
    tx: Tx,
    escritorioId: string,
    id: string,
  ): Promise<LinhaAusencia> {
    const linha = await tx.ausencia.findFirst({
      where: { id, escritorioId },
      select: SELECAO_AUSENCIA,
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    return linha;
  }

  private async obter(
    tx: Tx,
    escritorioId: string,
    id: string,
  ): Promise<AusenciaDto> {
    const linha = await this.exigirAusencia(tx, escritorioId, id);
    return this.paraDto(escritorioId, linha);
  }

  // Leitura de observacao (texto de saude) deixa rastro: uma linha LEU por resposta que trouxe observacao.
  private async auditarLeitura(
    tx: Tx,
    ator: Ator,
    itens: AusenciaDto[],
  ): Promise<void> {
    if (itens.some((i) => i.observacao !== null)) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Ausencia');
    }
  }

  private paraDto(escritorioId: string, linha: LinhaAusencia): AusenciaDto {
    const clara =
      linha.observacao === null
        ? null
        : this.decifrar(escritorioId, linha.id, linha.observacao);
    return ausenciaParaDto(linha, clara);
  }

  private cifrar(escritorioId: string, id: string, texto: string): string {
    return this.criptografia.cifrar(
      escritorioId,
      texto,
      aadDaObservacao(id, escritorioId),
    );
  }

  private decifrar(escritorioId: string, id: string, valor: string): string {
    return this.criptografia.decifrar(
      escritorioId,
      valor,
      aadDaObservacao(id, escritorioId),
    );
  }
}
