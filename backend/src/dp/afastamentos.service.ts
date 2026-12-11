import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import {
  diaCivil,
  hojeEmSaoPaulo,
  numeroDoDia,
  somarDias,
} from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import type {
  CriarAfastamentoDto,
  EncerrarAfastamentoDto,
  ListarAfastamentosDto,
  ProrrogarAfastamentoDto,
} from './dto-afastamento';
import {
  cifrarEspecie,
  cifrarObservacao,
  decifrarEspecie,
  decifrarObservacao,
} from './campos-afastamento';
import { RELOGIO, type Relogio } from './relogio';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';
import { bloqueioParaAfastamento } from './regras/bloqueios';
import { contemConteudoClinico } from './regras/conteudo-clinico';
import { prazoPendente } from './regras/pendencias-afastamento';
import {
  ESPECIES_AFASTAMENTO,
  prazoCorrente,
  type EspecieAfastamento,
  type EstadoAfastamento,
  type LinhaPrazo,
  type PrazoVigente,
} from './regras/prazos';

type Tx = Prisma.TransactionClient;

export type AfastamentoDto = {
  id: string;
  empresaClienteId: string;
  vinculoId: string;
  ausenciaOrigemId: string | null;
  especie: EspecieAfastamento;
  inicio: string;
  fim: string | null;
  observacao: string | null;
  criadoEm: string;
  prazo: PrazoVigente | null;
  // Coerencia CAT (design fase 2, task 8): aberto de acidente sem CAT propria nem CAT do
  // vinculo nos ultimos 30 dias. Campo sempre presente; so a listagem acende de verdade.
  alertaCat: boolean;
};

type LinhaAfastamento = Prisma.AfastamentoGetPayload<object>;

export type CandidatoPrazo = {
  afastamentoId: string;
  empresaClienteId: string;
  vinculoId: string;
  prazo: PrazoVigente;
};

const LIMITE_AFASTAMENTOS = 100;

// Afastamento como objeto do DP (spec DP, bloco D): a especie circula cifrada, o prazo corre
// da TabelaPrazoAfastamento (dado), e a nao-concomitancia por vinculo e travada com lock
// advisory na mesma transacao (padrao dos modulos). "Retorno com nova doenca" e derivado:
// o afastamento seguinte do mesmo vinculo com a MESMA especie comeca dentro da janela.
@Injectable()
export class AfastamentosService {
  private readonly logger = new Logger(AfastamentosService.name);

  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async criar(
    tx: Tx,
    ator: Ator,
    dto: CriarAfastamentoDto,
  ): Promise<AfastamentoDto> {
    const { escritorioId } = ator;
    if (dto.fim !== undefined && dto.fim < dto.inicio) {
      throw new BadRequestException('fim anterior ao inicio');
    }
    if (dto.observacao && contemConteudoClinico(dto.observacao)) {
      throw new BadRequestException('observacao com conteudo clinico');
    }
    await this.travarVinculo(tx, dto.vinculoId);
    const vinculo = await tx.vinculo.findFirst({
      where: { id: dto.vinculoId, escritorioId },
      select: { id: true, empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    if (dto.ausenciaOrigemId) {
      const ausencia = await tx.ausencia.findFirst({
        where: { id: dto.ausenciaOrigemId, escritorioId },
        select: { id: true },
      });
      if (!ausencia) throw new NotFoundException('referencia nao encontrada');
    }
    const fimNovo = dto.fim ?? null;
    const concomitante = await tx.afastamento.findFirst({
      where: {
        escritorioId,
        vinculoId: dto.vinculoId,
        OR: [
          { fim: null },
          { fim: { gte: new Date(`${dto.inicio}T00:00:00Z`) } },
        ],
        ...(fimNovo === null
          ? {}
          : { inicio: { lte: new Date(`${fimNovo}T00:00:00Z`) } }),
      },
      select: { id: true },
    });
    if (concomitante) {
      throw new ConflictException('afastamento em andamento');
    }
    await this.exigirSemFerias(
      tx,
      escritorioId,
      dto.vinculoId,
      { inicio: dto.inicio, fim: dto.fim ?? null },
    );
    const id = randomUUID();
    const criadoEm = new Date();
    await tx.afastamento.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: vinculo.empresaClienteId,
        vinculoId: vinculo.id,
        ausenciaOrigemId: dto.ausenciaOrigemId ?? null,
        especieCifrada: cifrarEspecie(
          this.criptografia,
          escritorioId,
          id,
          dto.especie,
        ),
        observacaoCifrada:
          dto.observacao !== undefined && dto.observacao.length > 0
            ? cifrarObservacao(
                this.criptografia,
                escritorioId,
                id,
                dto.observacao,
              )
            : null,
        inicio: new Date(`${dto.inicio}T00:00:00Z`),
        fim: dto.fim ? new Date(`${dto.fim}T00:00:00Z`) : null,
        criadoPorId: ator.usuarioId,
        criadoEm,
        atualizadoEm: criadoEm,
      },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'Afastamento', id);
    const linha = await tx.afastamento.findUniqueOrThrow({ where: { id } });
    await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    return this.paraResposta(tx, escritorioId, linha);
  }

  // Bloqueio duro no sentido DP (plano fase 2, task 11): nem criar, nem o periodo
  // resultante de encerrar/prorrogar pode alcancar ferias que ocupa o vinculo.
  private async exigirSemFerias(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    periodo: { inicio: string; fim: string | null },
  ): Promise<void> {
    const ferias = await tx.ausencia.findMany({
      where: {
        escritorioId,
        vinculoId,
        tipo: 'FERIAS',
        situacao: { in: SITUACOES_QUE_OCUPAM },
      },
      select: { inicio: true, fim: true },
    });
    const bloqueio = bloqueioParaAfastamento(
      periodo,
      ferias.map((f) => ({ inicio: diaCivil(f.inicio), fim: diaCivil(f.fim) })),
    );
    if (bloqueio) throw new ConflictException(bloqueio);
  }

  async listar(
    tx: Tx,
    ator: Ator,
    dto: ListarAfastamentosDto,
  ): Promise<{ itens: AfastamentoDto[]; ilegiveis: number }> {
    const { escritorioId } = ator;
    const linhas = await tx.afastamento.findMany({
      where: {
        escritorioId,
        ...(dto.vinculoId ? { vinculoId: dto.vinculoId } : {}),
        ...(dto.estado === 'aberto'
          ? { fim: null }
          : dto.estado === 'fechado'
            ? { fim: { not: null } }
            : {}),
      },
      orderBy: { inicio: 'asc' },
      take: LIMITE_AFASTAMENTOS,
    });
    const hoje = hojeEmSaoPaulo(this.relogio());
    const corte30 = new Date(`${somarDias(hoje, -30)}T00:00:00Z`);
    const ids = linhas.map((l) => l.id);
    const vinculoIds = [...new Set(linhas.map((l) => l.vinculoId))];
    const [catsLinkadas, catsRecentes] = await Promise.all([
      ids.length === 0
        ? Promise.resolve([] as { afastamentoId: string | null }[])
        : tx.cat.findMany({
            where: { escritorioId, afastamentoId: { in: ids } },
            select: { afastamentoId: true },
          }),
      vinculoIds.length === 0
        ? Promise.resolve([] as { vinculoId: string }[])
        : tx.cat.findMany({
            where: {
              escritorioId,
              vinculoId: { in: vinculoIds },
              criadoEm: { gte: corte30 },
            },
            select: { vinculoId: true },
          }),
    ]);
    const linkadas = new Set(
      catsLinkadas
        .map((c) => c.afastamentoId)
        .filter((x): x is string => x !== null),
    );
    const vinculosComCat = new Set(catsRecentes.map((c) => c.vinculoId));
    const itens: AfastamentoDto[] = [];
    let ilegiveis = 0;
    for (const linha of linhas) {
      try {
        const resposta = await this.paraResposta(tx, escritorioId, linha);
        resposta.alertaCat =
          resposta.fim === null &&
          resposta.especie === 'ACIDENTE_TRABALHO' &&
          !linkadas.has(linha.id) &&
          !vinculosComCat.has(linha.vinculoId);
        itens.push(resposta);
      } catch {
        ilegiveis += 1;
        this.logger.warn(
          JSON.stringify({ evento: 'afastamento_ilegivel', id: linha.id }),
        );
      }
    }
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    }
    return { itens, ilegiveis };
  }

  async prazo(tx: Tx, ator: Ator, id: string): Promise<AfastamentoDto> {
    const linha = await tx.afastamento.findFirst({
      where: { id, escritorioId: ator.escritorioId },
    });
    if (!linha) throw new NotFoundException('afastamento nao encontrado');
    await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    return this.paraResposta(tx, ator.escritorioId, linha);
  }

  async prorrogar(
    tx: Tx,
    ator: Ator,
    id: string,
    dto: ProrrogarAfastamentoDto,
  ): Promise<AfastamentoDto> {
    const { escritorioId } = ator;
    const linha = await tx.afastamento.findFirst({
      where: { id, escritorioId },
      select: { id: true, vinculoId: true },
    });
    if (!linha) throw new NotFoundException('afastamento nao encontrado');
    await this.travarVinculo(tx, linha.vinculoId);
    const atual = await tx.afastamento.findUniqueOrThrow({ where: { id } });
    if (atual.fim === null) {
      throw new ConflictException('afastamento aberto: feche para prorrogar');
    }
    const fimAtual = diaCivil(atual.fim);
    if (dto.inicio < fimAtual) {
      throw new BadRequestException('prorrogacao comeca antes do fim atual');
    }
    if (dto.fim <= fimAtual) {
      throw new BadRequestException('prorrogacao nao avanca o fim');
    }
    await this.exigirSemFerias(
      tx,
      escritorioId,
      linha.vinculoId,
      { inicio: diaCivil(atual.inicio), fim: dto.fim },
    );
    await tx.afastamentoProrrogacao.create({
      data: {
        id: randomUUID(),
        escritorioId,
        afastamentoId: id,
        inicio: new Date(`${dto.inicio}T00:00:00Z`),
        fim: new Date(`${dto.fim}T00:00:00Z`),
        criadoPorId: ator.usuarioId,
      },
    });
    await tx.afastamento.update({
      where: { id },
      data: { fim: new Date(`${dto.fim}T00:00:00Z`), atualizadoEm: new Date() },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'AfastamentoProrrogacao');
    await this.auditoria.registrar(tx, ator, 'ALTEROU', 'Afastamento', id);
    const gravado = await tx.afastamento.findUniqueOrThrow({ where: { id } });
    await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    return this.paraResposta(tx, escritorioId, gravado);
  }

  async encerrar(
    tx: Tx,
    ator: Ator,
    id: string,
    dto: EncerrarAfastamentoDto,
  ): Promise<AfastamentoDto> {
    const { escritorioId } = ator;
    const linha = await tx.afastamento.findFirst({
      where: { id, escritorioId },
      select: { id: true, vinculoId: true },
    });
    if (!linha) throw new NotFoundException('afastamento nao encontrado');
    await this.travarVinculo(tx, linha.vinculoId);
    const atual = await tx.afastamento.findUniqueOrThrow({ where: { id } });
    if (atual.fim !== null) {
      throw new ConflictException('afastamento ja encerrado');
    }
    const inicio = diaCivil(atual.inicio);
    if (dto.fim < inicio) {
      throw new BadRequestException('fim anterior ao inicio');
    }
    // encerrar com um afastamento depois no mesmo vinculo so existe por dado semeado a mao
    // (o criar barra concomitantes); fechar por cima dele duplicaria cobertura.
    const seguinte = await tx.afastamento.findFirst({
      where: {
        escritorioId,
        vinculoId: linha.vinculoId,
        id: { not: id },
        inicio: { gt: atual.inicio, lte: new Date(`${dto.fim}T00:00:00Z`) },
      },
      select: { id: true },
    });
    if (seguinte) throw new ConflictException('afastamento sobreposto');
    await this.exigirSemFerias(
      tx,
      escritorioId,
      linha.vinculoId,
      { inicio, fim: dto.fim },
    );
    await tx.afastamento.update({
      where: { id },
      data: {
        fim: new Date(`${dto.fim}T00:00:00Z`),
        atualizadoEm: new Date(),
      },
    });
    await this.auditoria.registrar(tx, ator, 'ALTEROU', 'Afastamento', id);
    const gravado = await tx.afastamento.findUniqueOrThrow({ where: { id } });
    await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    return this.paraResposta(tx, escritorioId, gravado);
  }

  private async travarVinculo(tx: Tx, vinculoId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${vinculoId}, 0))`;
  }

  // Prazo vigente: a linha da tabela (dado) decide; `novaDoencaAposRetorno` vem do afastamento
  // seguinte do mesmo vinculo com a mesma especie comecando dentro da janela da regra.
  private async paraResposta(
    tx: Tx,
    escritorioId: string,
    linha: LinhaAfastamento,
  ): Promise<AfastamentoDto> {
    const especie = decifrarEspecie(
      this.criptografia,
      escritorioId,
      linha.id,
      linha.especieCifrada,
    ) as EspecieAfastamento;
    if (!ESPECIES_AFASTAMENTO.includes(especie)) {
      throw new Error('especie fora da lista');
    }
    const observacao = linha.observacaoCifrada
      ? decifrarObservacao(
          this.criptografia,
          escritorioId,
          linha.id,
          linha.observacaoCifrada,
        )
      : null;
    const hoje = hojeEmSaoPaulo(this.relogio());
    const inicio = diaCivil(linha.inicio);
    const fim = linha.fim ? diaCivil(linha.fim) : null;
    const estado: EstadoAfastamento = {
      especie,
      inicio,
      fim,
      diasAcumulados: this.diasAcumulados(inicio, fim, hoje),
      novaDoencaAposRetorno: await this.novaDoencaAposRetorno(
        tx,
        escritorioId,
        linha,
        especie,
      ),
      retornoEm: fim,
    };
    const linhasTabela = await tx.tabelaPrazoAfastamento.findMany({
      orderBy: { codigo: 'asc' },
    });
    const prazo = prazoCorrente(
      estado,
      linhasTabela as unknown as LinhaPrazo[],
    );
    return {
      id: linha.id,
      empresaClienteId: linha.empresaClienteId,
      vinculoId: linha.vinculoId,
      ausenciaOrigemId: linha.ausenciaOrigemId,
      especie,
      inicio,
      fim,
      observacao,
      criadoEm: linha.criadoEm.toISOString(),
      prazo,
      alertaCat: false,
    };
  }

  private diasAcumulados(
    inicio: string,
    fim: string | null,
    hoje: string,
  ): number {
    const ultimo = fim ?? (hoje < inicio ? inicio : hoje);
    return numeroDoDia(ultimo) - numeroDoDia(inicio) + 1;
  }

  private async novaDoencaAposRetorno(
    tx: Tx,
    escritorioId: string,
    linha: LinhaAfastamento,
    especie: EspecieAfastamento,
  ): Promise<string | null> {
    if (linha.fim === null) return null;
    const proximo = await tx.afastamento.findFirst({
      where: {
        escritorioId,
        vinculoId: linha.vinculoId,
        id: { not: linha.id },
        inicio: { gt: linha.fim },
      },
      orderBy: { inicio: 'asc' },
    });
    if (!proximo) return null;
    try {
      const especieProxima = decifrarEspecie(
        this.criptografia,
        escritorioId,
        proximo.id,
        proximo.especieCifrada,
      );
      return especieProxima === especie ? diaCivil(proximo.inicio) : null;
    } catch {
      return null;
    }
  }

  // Candidatos da fonte AFASTAMENTO_PRAZO (motor 18): afastamentos cujo prazo vigente vence em
  // ate 15 dias (ou ja venceu). Ilegiveis sao pulados com aviso; teto de listagem vira
  // truncado, que o motor interpreta como "nao posso resolver ninguem desta origem".
  async candidatosPrazo(
    tx: Tx,
    escritorioId: string,
  ): Promise<{ candidatos: CandidatoPrazo[]; truncado: boolean }> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const linhas = await tx.afastamento.findMany({
      where: { escritorioId },
      orderBy: { inicio: 'desc' },
      take: LIMITE_AFASTAMENTOS + 1,
    });
    const truncado = linhas.length > LIMITE_AFASTAMENTOS;
    const candidatos: CandidatoPrazo[] = [];
    for (const linha of linhas.slice(0, LIMITE_AFASTAMENTOS)) {
      try {
        const resposta = await this.paraResposta(tx, escritorioId, linha);
        const prazo = resposta.prazo;
        if (prazo !== null && prazoPendente(prazo, hoje)) {
          candidatos.push({
            afastamentoId: linha.id,
            empresaClienteId: linha.empresaClienteId,
            vinculoId: linha.vinculoId,
            prazo,
          });
        }
      } catch {
        this.logger.warn(
          JSON.stringify({
            evento: 'afastamento_ilegivel',
            id: linha.id,
            contexto: 'fonte-prazo',
          }),
        );
      }
    }
    return { candidatos, truncado };
  }
}
