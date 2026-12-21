import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { ModulosService } from '../modulos/modulos.service';
import { diaCivilValido, diaComoData } from '../pessoas/regras';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  AtualizarAusenciaDto,
  CriarAusenciaDto,
  ListarAusenciasDto,
} from './dto';
import { AusenciaDto, SELECAO_AUSENCIA } from './ausencia-dto';
import {
  auditarLeituraDeTexto,
  cifrarEspecie,
  cifrarObservacao,
  exigirAusencia,
  exigirNaoColetiva,
  paraDtoAusencia,
  travarVinculo,
  Tx,
} from './ausencia-base';
import {
  exigirCamposDaFolha,
  exigirPeriodo,
  observacaoValida,
  situacaoInicial,
  TipoAusencia,
  validarAusencia,
} from './regras';
import { type Relogio, RELOGIO } from './relogio';
import {
  outrasParaSobreposicao,
  verificarBloqueioAusencia,
} from './bloqueio-saude';

export type CalendarioDeAusencias = {
  dias: { data: string; ausentes: number }[];
  itens: AusenciaDto[];
};

// Janela do calendario (de/ate): so o que o desenho precisa, sem observacao.
export type ItemJanela = {
  id: string;
  vinculoId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  situacao: string;
};

// Pedido pendente, aceito ou registrado entram no calendario. Recusada e cancelada ficam de fora.
const SITUACOES_NO_CALENDARIO = ['PEDIDA', 'PREVISTA', 'REGISTRADA'];
const LIMITE_LISTA = 200;
const pad2 = (n: number) => String(n).padStart(2, '0');

// Quem chama define o escritorio e o usuario (vindos do token). Nunca mensagem com observacao.
@Injectable()
export class AusenciasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly modulos: ModulosService,
  ) {}

  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarAusenciaDto,
  ): Promise<AusenciaDto & { alerta?: string }> {
    const inicio = diaCivilValido(dto.inicio, 'inicio');
    const fim = diaCivilValido(dto.fim, 'fim');
    exigirPeriodo(inicio, fim);
    exigirCamposDaFolha(dto.tipo, dto);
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
          await outrasParaSobreposicao(
            tx,
            this.modulos,
            escritorioId,
            dto.vinculoId,
            dto.tipo,
          ),
        );
        const { bloqueio, alerta } = await verificarBloqueioAusencia(
          tx,
          this.modulos,
          escritorioId,
          dto.vinculoId,
          dto.tipo,
          { inicio, fim },
        );
        if (bloqueio) throw new ConflictException(bloqueio);
        const criada = await tx.ausencia.create({
          data: {
            id,
            escritorioId,
            vinculoId: dto.vinculoId,
            tipo: dto.tipo,
            inicio: diaComoData(inicio),
            fim: diaComoData(fim),
            situacao: situacaoInicial(dto.tipo),
            abonoDias: dto.abonoDias ?? null,
            especie:
              dto.especie == null
                ? null
                : cifrarEspecie(
                    this.criptografia,
                    escritorioId,
                    id,
                    dto.especie,
                  ),
            observacao:
              observacao === null
                ? null
                : cifrarObservacao(
                    this.criptografia,
                    escritorioId,
                    id,
                    observacao,
                  ),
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
        const resposta = this.paraDto(escritorioId, criada);
        return alerta === null ? resposta : { ...resposta, alerta };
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
        await auditarLeituraDeTexto(
          this.auditoria,
          tx,
          { escritorioId, usuarioId },
          itens,
        );
        return { itens };
      },
      { usuarioId },
    );
  }

  // Calendario do mes (AAAA-MM): contagem de ausentes por dia (so ids, sem nome) e ate 200 itens.
  // Recusada e cancelada ficam de fora.
  async calendario(
    escritorioId: string,
    usuarioId: string,
    consulta: { mes: string; empresaClienteId?: string },
  ): Promise<CalendarioDeAusencias> {
    const [ano, mes] = consulta.mes.split('-').map(Number);
    const primeiro = `${ano}-${pad2(mes)}-01`;
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const ultimo = `${ano}-${pad2(mes)}-${pad2(ultimoDia)}`;
    const where: Prisma.AusenciaWhereInput = {
      escritorioId,
      situacao: { in: SITUACOES_NO_CALENDARIO },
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
        await auditarLeituraDeTexto(
          this.auditoria,
          tx,
          { escritorioId, usuarioId },
          itens,
        );
        return { dias, itens };
      },
      { usuarioId },
    );
  }

  // Calendario por janela [de, ate] (ate 92 dias, validada antes): so id, vinculo, tipo, datas e situacao. Sem observacao.
  async janela(
    escritorioId: string,
    usuarioId: string,
    de: string,
    ate: string,
    empresaClienteId?: string,
  ): Promise<{ itens: ItemJanela[] }> {
    const where: Prisma.AusenciaWhereInput = {
      escritorioId,
      situacao: { in: SITUACOES_NO_CALENDARIO },
      inicio: { lte: diaComoData(ate) },
      fim: { gte: diaComoData(de) },
    };
    if (empresaClienteId !== undefined) {
      where.vinculo = { empresaClienteId };
    }
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.ausencia.findMany({
          where,
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          take: LIMITE_LISTA,
          select: {
            id: true,
            vinculoId: true,
            tipo: true,
            inicio: true,
            fim: true,
            situacao: true,
          },
        });
        const itens = linhas.map((l) => ({
          id: l.id,
          vinculoId: l.vinculoId,
          tipo: l.tipo as TipoAusencia,
          inicio: diaCivil(l.inicio),
          fim: diaCivil(l.fim),
          situacao: l.situacao,
        }));
        return { itens };
      },
      { usuarioId },
    );
  }

  // Corpo vazio = 400. Ausencia cancelada, pedido (use as rotas de pedido) nao mudam (409). Trocar datas revalida tudo sob o lock.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: AtualizarAusenciaDto,
  ): Promise<AusenciaDto & { alerta?: string }> {
    if (
      dto.inicio === undefined &&
      dto.fim === undefined &&
      dto.observacao === undefined &&
      dto.abonoDias === undefined &&
      dto.especie === undefined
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
        const previa = await exigirAusencia(tx, escritorioId, id);
        const vinculo = await travarVinculo(tx, escritorioId, previa.vinculoId);
        // Relida depois do lock: outra transacao pode ter cancelado ou alterado enquanto esperava.
        const atual = await exigirAusencia(tx, escritorioId, id);
        exigirNaoColetiva(atual);
        if (atual.situacao === 'CANCELADA') {
          throw new ConflictException(
            'ausencia cancelada nao pode ser alterada',
          );
        }
        if (atual.situacao === 'PEDIDA' || atual.situacao === 'RECUSADA') {
          throw new ConflictException(
            'pedido nao pode ser alterado por aqui; use aprovar, recusar ou desfazer',
          );
        }
        exigirCamposDaFolha(atual.tipo as TipoAusencia, dto);
        if (dto.abonoDias !== undefined || dto.especie !== undefined) {
          await this.exigirCompetenciaNaoFechada(
            tx,
            escritorioId,
            atual.vinculoId,
            diaCivil(atual.inicio),
            diaCivil(atual.fim),
          );
        }
        const inicio = inicioNovo ?? diaCivil(atual.inicio);
        const fim = fimNovo ?? diaCivil(atual.fim);
        let alerta: string | null = null;
        if (inicioNovo !== undefined || fimNovo !== undefined) {
          validarAusencia(
            { id, tipo: atual.tipo as TipoAusencia, inicio, fim },
            vinculo,
            agora,
            await outrasParaSobreposicao(
              tx,
              this.modulos,
              escritorioId,
              atual.vinculoId,
              atual.tipo,
            ),
          );
          const { bloqueio, alerta: alertaNovo } =
            await verificarBloqueioAusencia(
              tx,
              this.modulos,
              escritorioId,
              atual.vinculoId,
              atual.tipo,
              { inicio, fim },
              id,
            );
          if (bloqueio) throw new ConflictException(bloqueio);
          alerta = alertaNovo;
        }
        const dados: Prisma.AusenciaUpdateManyMutationInput = {};
        if (inicioNovo !== undefined) dados.inicio = diaComoData(inicioNovo);
        if (fimNovo !== undefined) dados.fim = diaComoData(fimNovo);
        if (dto.abonoDias !== undefined) dados.abonoDias = dto.abonoDias;
        if (dto.especie !== undefined) {
          dados.especie =
            dto.especie === null
              ? null
              : cifrarEspecie(this.criptografia, escritorioId, id, dto.especie);
        }
        if (observacao !== undefined) {
          dados.observacao =
            observacao === null
              ? null
              : cifrarObservacao(
                  this.criptografia,
                  escritorioId,
                  id,
                  observacao,
                );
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
        const resposta = await this.obter(tx, escritorioId, id);
        return alerta === null ? resposta : { ...resposta, alerta };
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
        const atual = await exigirAusencia(tx, escritorioId, id);
        exigirNaoColetiva(atual);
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
        const atual = await exigirAusencia(tx, escritorioId, id);
        exigirNaoColetiva(atual);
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

  // Competencia FECHADA que cubre o periodo bloqueia a troca de abono ou especie (reabrir antes).
  // CONSOLIDADA ou CALCULADA: vale reconsolidar a competencia para o calculo usar o novo valor.
  private async exigirCompetenciaNaoFechada(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    vinculoId: string,
    inicio: string,
    fim: string,
  ): Promise<void> {
    const vinculo = await tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId },
      select: { empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('nao encontrado');
    const indiceDe = (dia: string) => {
      const [ano, mes] = dia.split('-').map(Number);
      return ano * 12 + mes - 1;
    };
    const fechadas = await tx.competenciaFolha.findMany({
      where: {
        escritorioId,
        empresaClienteId: vinculo.empresaClienteId,
        estado: 'FECHADA',
        ano: { gte: Number(inicio.slice(0, 4)), lte: Number(fim.slice(0, 4)) },
      },
      select: { ano: true, mes: true },
    });
    const cruza = fechadas.some((c) => {
      const indice = c.ano * 12 + c.mes - 1;
      return indice >= indiceDe(inicio) && indice <= indiceDe(fim);
    });
    if (cruza) {
      throw new ConflictException(
        'competencia fechada: reabra a competencia antes de alterar a ausencia',
      );
    }
  }

  private async obter(
    tx: Tx,
    escritorioId: string,
    id: string,
  ): Promise<AusenciaDto> {
    const linha = await exigirAusencia(tx, escritorioId, id);
    return this.paraDto(escritorioId, linha);
  }

  private paraDto(
    escritorioId: string,
    linha: Parameters<typeof paraDtoAusencia>[2],
  ): AusenciaDto {
    return paraDtoAusencia(this.criptografia, escritorioId, linha);
  }
}
