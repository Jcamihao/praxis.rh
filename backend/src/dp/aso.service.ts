import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { diaCivil, hojeEmSaoPaulo, somarDias } from '../comum/datas';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';
import {
  ARMAZENAMENTO_DOCUMENTO,
  type ArmazenamentoDocumento,
} from '../armazenamento/armazenamento-documento';
import {
  detectarTipo,
  TAMANHO_MAXIMO_ARQUIVO,
} from '../documentos/tipo-arquivo';
import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  AssinaturaService,
  type AssinaturaDto,
  type SituacaoAssinatura,
} from './assinatura.service';
import { decifrarEspecie } from './campos-afastamento';
import { ESPECIES_AFASTAMENTO, type EspecieAfastamento } from './regras/prazos';
import type { AnexarAsoDto, CriarAsoDto, ListarAsosDto } from './dto-aso';
import { RELOGIO, type Relogio } from './relogio';
import {
  periodicidadeAplicavel,
  type LinhaPeriodicidade,
} from './regras/periodicidade';
import {
  derivarSaude,
  type AfastamentoParaValidade,
  type AsoParaValidade,
  type DerivacaoSaude,
  type Ocupante,
} from './regras/validade';
import {
  RESULTADOS_ASO,
  TIPOS_ASO,
  cifrarEmissor,
  cifrarObservacao,
  cifrarResultado,
  decifrarEmissor,
  decifrarObservacao,
  decifrarResultado,
  type ResultadoAso,
  type TipoAso,
} from './campos-aso';
import { contemConteudoClinico } from './regras/conteudo-clinico';

type Tx = Prisma.TransactionClient;

export type AsoDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAso;
  realizadaEm: string;
  resultado: ResultadoAso;
  emissor: string;
  observacao: string | null;
  arquivoId: string | null;
  corrigida: boolean;
  corrigindoId: string | null;
};

type LinhaAso = Prisma.AsoGetPayload<object>;

export type AsoListaItem = AsoDto & {
  derive: Pick<DerivacaoSaude, 'venceEm' | 'adiadoPara' | 'causaAdiamento'>;
};

export type ActivoSemAso = {
  vinculoId: string;
  motivo: 'SEM_ASO' | 'ASO_VENCIDO' | 'RETORNO_PENDENTE';
};

type ContextoSaude = {
  // Tudo derivavel do escritorio em uma passada: ASOs valdas (corrigendas excluem as
  // corrigidas), afastamentos com especie decifrada, ferias que ocupam e a linha vigente.
  validasPorVinculo: Map<string, AsoParaValidade[]>;
  linhasValidas: LinhaAso[];
  corrigidas: Set<string>;
  derivePorVinculo: Map<string, DerivacaoSaude>;
  empresaPorVinculo: Map<string, string>;
  truncado: boolean;
  ilegiveis: number;
};

export type PendenciaAsoVencendo = {
  asoSemeadoraId: string;
  empresaClienteId: string;
  vinculoId: string;
  venceEm: string;
  causa: 'FERIAS' | 'AFASTAMENTO' | null;
};

export type PendenciaAsoRetorno = {
  afastamentoId: string;
  empresaClienteId: string;
  vinculoId: string;
  retornoEm: string;
};

const LIMITE_ASOS = 200;

// O que a assinatura cobre: tudo que o ASO diz, menos o que muda sem alterar o documento
// (a flag derivada `corrigida`).
function camposAssinaveisDoAso(aso: AsoDto) {
  return {
    vinculoId: aso.vinculoId,
    tipo: aso.tipo,
    realizadaEm: aso.realizadaEm,
    resultado: aso.resultado,
    emissor: aso.emissor,
    observacao: aso.observacao,
    arquivoId: aso.arquivoId,
    corrigindoId: aso.corrigindoId,
  };
}

// Fallback teorico: o seed global garante as duas linhas; sem elas nada deriva e a regra
// pisa no padrao NR-7 de 24 meses em vez de explodir a lista inteira.
const PADRAO_NR7: LinhaPeriodicidade = {
  codigo: 'PERIODICO_PADRAO',
  mesesValidade: 24,
};

// ASO como objeto do DP (design fase 2, task 3): resultado/emissor/observacao cifrados no
// banco, correcao por append (a corrigida nunca e apagada nem regrava; a nova linha aponta
// corrigindoId e audita ALTEROU na original). Ilegivel na decifragem = erro, nunca dado chumbado.
@Injectable()
export class AsoService {
  private readonly logger = new Logger(AsoService.name);

  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(ARMAZENAMENTO_DOCUMENTO)
    private readonly armazenamento: ArmazenamentoDocumento,
    private readonly assinaturas: AssinaturaService,
  ) {}

  async assinar(
    tx: Tx,
    ator: Ator,
    id: string,
    hashEsperado: string,
  ): Promise<AssinaturaDto> {
    const aso = await this.obterParaAssinatura(tx, ator, id);
    if (aso.corrigida) {
      throw new ConflictException('aso corrigido nao pode ser assinado');
    }
    const assinatura = await this.assinaturas.assinar(
      tx,
      ator,
      'ASO',
      id,
      camposAssinaveisDoAso(aso),
      hashEsperado,
    );
    return assinatura;
  }

  async assinatura(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<SituacaoAssinatura> {
    const aso = await this.obterParaAssinatura(tx, ator, id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return this.assinaturas.situacao(
      tx,
      ator.escritorioId,
      'ASO',
      id,
      camposAssinaveisDoAso(aso),
    );
  }

  private async obterParaAssinatura(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<AsoDto> {
    const linha = await tx.aso.findFirst({
      where: { id, escritorioId: ator.escritorioId },
    });
    if (!linha) throw new NotFoundException('aso nao encontrado');
    return this.paraResposta(tx, ator.escritorioId, linha);
  }

  async criar(tx: Tx, ator: Ator, dto: CriarAsoDto): Promise<AsoDto> {
    const { escritorioId } = ator;
    if (dto.observacao && contemConteudoClinico(dto.observacao)) {
      throw new BadRequestException('observacao com conteudo clinico');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: dto.vinculoId, escritorioId },
      select: { id: true, empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    if (dto.corrigindoId) {
      const original = await tx.aso.findFirst({
        where: { id: dto.corrigindoId, escritorioId },
        select: { id: true, vinculoId: true },
      });
      if (!original || original.vinculoId !== dto.vinculoId) {
        throw new NotFoundException('aso nao encontrado');
      }
    }
    const id = randomUUID();
    await tx.aso.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: vinculo.empresaClienteId,
        vinculoId: vinculo.id,
        tipo: dto.tipo,
        realizadaEm: new Date(`${dto.realizadaEm}T00:00:00Z`),
        resultadoCifrada: cifrarResultado(
          this.criptografia,
          escritorioId,
          id,
          dto.resultado,
        ),
        emissorCifrada: cifrarEmissor(
          this.criptografia,
          escritorioId,
          id,
          dto.emissor,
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
        corrigindoId: dto.corrigindoId ?? null,
        criadoPorId: ator.usuarioId,
      },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'Aso', id);
    if (dto.corrigindoId) {
      await this.auditoria.registrar(
        tx,
        ator,
        'ALTEROU',
        'Aso',
        dto.corrigindoId,
      );
    }
    const linha = await tx.aso.findUniqueOrThrow({ where: { id } });
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return this.paraResposta(tx, escritorioId, linha);
  }

  async obter(tx: Tx, ator: Ator, id: string): Promise<AsoDto> {
    const linha = await tx.aso.findFirst({
      where: { id, escritorioId: ator.escritorioId },
    });
    if (!linha) throw new NotFoundException('aso nao encontrado');
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return this.paraResposta(tx, ator.escritorioId, linha);
  }

  async listar(
    tx: Tx,
    ator: Ator,
    dto: ListarAsosDto,
  ): Promise<{ itens: AsoListaItem[]; ilegiveis: number }> {
    const { escritorioId } = ator;
    const ctx = await this.contexto(tx, escritorioId);
    const hoje = hojeEmSaoPaulo(this.relogio());
    const tetoJanela = dto.janela ? somarDias(hoje, Number(dto.janela)) : null;
    const itens: AsoListaItem[] = [];
    let ilegiveis = ctx.ilegiveis;
    for (const linha of ctx.linhasValidas) {
      if (dto.vinculoId && linha.vinculoId !== dto.vinculoId) continue;
      if (dto.tipo && linha.tipo !== dto.tipo) continue;
      const derive = ctx.derivePorVinculo.get(linha.vinculoId);
      if (!derive) continue;
      if (
        tetoJanela !== null &&
        (derive.venceEm === null || derive.venceEm > tetoJanela)
      ) {
        continue;
      }
      try {
        const dtoLinha = this.montarDto(
          escritorioId,
          linha,
          ctx.corrigidas.has(linha.id),
        );
        itens.push({ ...dtoLinha, derive });
      } catch {
        ilegiveis += 1;
        this.logger.warn(
          JSON.stringify({ evento: 'aso_ilegivel', id: linha.id }),
        );
      }
    }
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    }
    return { itens, ilegiveis };
  }

  async ativosSemAso(
    tx: Tx,
    ator: Ator,
  ): Promise<{ itens: ActivoSemAso[]; total: number }> {
    const { escritorioId } = ator;
    const ctx = await this.contexto(tx, escritorioId);
    const vinculos = await tx.vinculo.findMany({
      where: { escritorioId, dataDesligamento: null },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    const itens: ActivoSemAso[] = [];
    for (const vinculo of vinculos) {
      const derive = ctx.derivePorVinculo.get(vinculo.id);
      if (!derive || derive.asoSemeadoraId === null) {
        itens.push({ vinculoId: vinculo.id, motivo: 'SEM_ASO' });
      } else if (derive.semAsoValido) {
        itens.push({ vinculoId: vinculo.id, motivo: 'ASO_VENCIDO' });
      } else if (derive.retornoPendente !== null) {
        itens.push({ vinculoId: vinculo.id, motivo: 'RETORNO_PENDENTE' });
      }
    }
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return { itens, total: itens.length };
  }

  // Sementes para as fontes ASO_VENCENDO/ASO_RETORNO do motor 18 (plano fase 2, task 10).
  // Vencendo: vencimento efetivo (derive ja aplica a postergacao) ate 30 dias; vencida so
  // entra postergada (causa != null) — vencida por descuido e violacao, aparece em
  // ativos-sem-aso e nao vira pendencia. Ordena por data e id: o teto corta por igual.
  async pendencias(
    tx: Tx,
    escritorioId: string,
  ): Promise<{
    vencendo: PendenciaAsoVencendo[];
    retorno: PendenciaAsoRetorno[];
    truncado: boolean;
  }> {
    const ctx = await this.contexto(tx, escritorioId);
    const hoje = hojeEmSaoPaulo(this.relogio());
    const tetoJanela = somarDias(hoje, 30);
    const vencendo: PendenciaAsoVencendo[] = [];
    const retorno: PendenciaAsoRetorno[] = [];
    for (const [vinculoId, derive] of ctx.derivePorVinculo) {
      const empresaClienteId = ctx.empresaPorVinculo.get(vinculoId);
      if (!empresaClienteId) continue;
      if (derive.retornoPendente !== null) {
        retorno.push({
          afastamentoId: derive.retornoPendente.afastamentoId,
          empresaClienteId,
          vinculoId,
          retornoEm: derive.retornoPendente.retornoEm,
        });
      }
      if (derive.asoSemeadoraId === null || derive.venceEm === null) continue;
      if (derive.venceEm > tetoJanela) continue;
      if (derive.venceEm < hoje && derive.causaAdiamento === null) continue;
      vencendo.push({
        asoSemeadoraId: derive.asoSemeadoraId,
        empresaClienteId,
        vinculoId,
        venceEm: derive.venceEm,
        causa: derive.causaAdiamento,
      });
    }
    const porData = (a: { venceEm: string }, b: { venceEm: string }): number =>
      a.venceEm === b.venceEm ? 0 : a.venceEm < b.venceEm ? -1 : 1;
    vencendo.sort(porData);
    retorno.sort((a, b) =>
      a.retornoEm === b.retornoEm ? 0 : a.retornoEm < b.retornoEm ? -1 : 1,
    );
    return { vencendo, retorno, truncado: ctx.truncado };
  }

  private async contexto(tx: Tx, escritorioId: string): Promise<ContextoSaude> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const [linhasTabela, overrides, asosRows, afastRows, feriasRows] =
      await Promise.all([
        tx.tabelaPeriodicidade.findMany({ orderBy: { codigo: 'asc' } }),
        tx.periodicidadeOverride.findMany({
          where: { escritorioId },
          orderBy: [{ vigenteDesde: 'asc' }, { codigo: 'asc' }],
          take: LIMITE_ASOS + 1,
        }),
        tx.aso.findMany({
          where: { escritorioId },
          orderBy: [{ realizadaEm: 'asc' }, { id: 'asc' }],
          take: LIMITE_ASOS + 1,
        }),
        tx.afastamento.findMany({
          where: { escritorioId },
          orderBy: { inicio: 'asc' },
          take: LIMITE_ASOS + 1,
        }),
        tx.ausencia.findMany({
          where: {
            escritorioId,
            tipo: 'FERIAS',
            situacao: { in: SITUACOES_QUE_OCUPAM },
          },
          orderBy: { inicio: 'asc' },
          take: LIMITE_ASOS + 1,
        }),
      ]);
    const truncado =
      asosRows.length > LIMITE_ASOS ||
      afastRows.length > LIMITE_ASOS ||
      feriasRows.length > LIMITE_ASOS;
    if (truncado) {
      this.logger.warn(
        JSON.stringify({ evento: 'saude_contexto_truncado', escritorioId }),
      );
    }
    // Periodicidade aplicada por empresa: override vigente (task 7) em lote, uma passada por
    // empresa; sem linha nenhuma (inconsistente) cai no padrao NR-7 com aviso.
    const linhasFormatadas = linhasTabela.map((l) => ({
      codigo: l.codigo as LinhaPeriodicidade['codigo'],
      mesesValidade: l.mesesValidade,
    }));
    const overridesPorEmpresa = new Map<
      string,
      { codigo: LinhaPeriodicidade['codigo']; vigenteDesde: string }[]
    >();
    for (const o of overrides.slice(0, LIMITE_ASOS)) {
      const lista = overridesPorEmpresa.get(o.empresaClienteId) ?? [];
      lista.push({
        codigo: o.codigo as LinhaPeriodicidade['codigo'],
        vigenteDesde: diaCivil(o.vigenteDesde),
      });
      overridesPorEmpresa.set(o.empresaClienteId, lista);
    }
    const linhaPorEmpresa = new Map<string, LinhaPeriodicidade>();
    for (const [empresaId, ov] of overridesPorEmpresa) {
      linhaPorEmpresa.set(
        empresaId,
        periodicidadeAplicavel(linhasFormatadas, ov, hoje) ?? PADRAO_NR7,
      );
    }
    const linhaPadrao =
      periodicidadeAplicavel(linhasFormatadas, [], hoje) ?? PADRAO_NR7;
    const empresaPorVinculo = new Map<string, string>();
    const vinculosBase = await tx.vinculo.findMany({
      where: { escritorioId },
      select: { id: true, empresaClienteId: true },
      take: LIMITE_ASOS * 4,
    });
    for (const v of vinculosBase) {
      empresaPorVinculo.set(v.id, v.empresaClienteId);
    }

    const asosCortados = asosRows.slice(0, LIMITE_ASOS);
    const corrigidas = new Set(
      asosCortados
        .filter((a) => a.corrigindoId !== null)
        .map((a) => a.corrigindoId as string),
    );
    const validas = asosCortados.filter((a) => !corrigidas.has(a.id));

    const afastamentos: AfastamentoParaValidade[] = [];
    for (const a of afastRows.slice(0, LIMITE_ASOS)) {
      let especie: EspecieAfastamento = 'OUTRA';
      try {
        const decifrada = decifrarEspecie(
          this.criptografia,
          escritorioId,
          a.id,
          a.especieCifrada,
        );
        if (ESPECIES_AFASTAMENTO.includes(decifrada as EspecieAfastamento)) {
          especie = decifrada as EspecieAfastamento;
        }
      } catch {
        especie = 'OUTRA';
      }
      afastamentos.push({
        id: a.id,
        inicio: diaCivil(a.inicio),
        fim: a.fim ? diaCivil(a.fim) : null,
        especie,
      });
    }

    const validasPorVinculo = new Map<string, AsoParaValidade[]>();
    for (const a of validas) {
      const lista = validasPorVinculo.get(a.vinculoId) ?? [];
      lista.push({
        id: a.id,
        tipo: a.tipo as AsoParaValidade['tipo'],
        realizadaEm: diaCivil(a.realizadaEm),
      });
      validasPorVinculo.set(a.vinculoId, lista);
    }
    const afastPorVinculo = new Map<string, AfastamentoParaValidade[]>();
    for (const a of afastamentos) {
      const lista =
        afastPorVinculo.get(
          (
            afastRows.slice(0, LIMITE_ASOS).find((r) => r.id === a.id) as {
              vinculoId: string;
            }
          ).vinculoId,
        ) ?? [];
      lista.push(a);
      afastPorVinculo.set(
        (
          afastRows.slice(0, LIMITE_ASOS).find((r) => r.id === a.id) as {
            vinculoId: string;
          }
        ).vinculoId,
        lista,
      );
    }
    const feriasPorVinculo = new Map<string, Ocupante[]>();
    for (const f of feriasRows.slice(0, LIMITE_ASOS)) {
      const lista = feriasPorVinculo.get(f.vinculoId) ?? [];
      lista.push({
        id: f.id,
        inicio: diaCivil(f.inicio),
        fim: diaCivil(f.fim),
        causa: 'FERIAS',
      });
      feriasPorVinculo.set(f.vinculoId, lista);
    }

    const vinculosComAlgo = new Set<string>([
      ...validasPorVinculo.keys(),
      ...afastPorVinculo.keys(),
      ...feriasPorVinculo.keys(),
    ]);
    const derivePorVinculo = new Map<string, DerivacaoSaude>();
    for (const vinculoId of vinculosComAlgo) {
      const afastDoVinculo = afastPorVinculo.get(vinculoId) ?? [];
      const ocupantes: Ocupante[] = [
        ...(feriasPorVinculo.get(vinculoId) ?? []),
        ...afastDoVinculo.map((a) => ({
          id: a.id,
          inicio: a.inicio,
          fim: a.fim,
          causa: 'AFASTAMENTO' as const,
        })),
      ];
      const empresaId = empresaPorVinculo.get(vinculoId);
      derivePorVinculo.set(
        vinculoId,
        derivarSaude(
          validasPorVinculo.get(vinculoId) ?? [],
          (empresaId ? linhaPorEmpresa.get(empresaId) : undefined) ??
            linhaPadrao,
          ocupantes,
          afastDoVinculo,
          hoje,
        ),
      );
    }
    return {
      validasPorVinculo,
      linhasValidas: validas,
      corrigidas,
      derivePorVinculo,
      empresaPorVinculo,
      truncado,
      ilegiveis: 0,
    };
  }

  // Anexo do ASO (design fase 2, task 6): o binario mora no armazenamento de documentos do
  // projeto (cifrado, AAD com o id); na tabela so o arquivoId — e o grant de UPDATE do app e
  // justamente essa coluna. Subir de novo substitui: grava, aponta e apaga o anterior.
  async anexar(
    tx: Tx,
    ator: Ator,
    id: string,
    dto: AnexarAsoDto,
  ): Promise<{ arquivoId: string }> {
    const { escritorioId } = ator;
    const linha = await tx.aso.findFirst({
      where: { id, escritorioId },
      select: { id: true, arquivoId: true },
    });
    if (!linha) throw new NotFoundException('aso nao encontrado');
    const conteudo = Buffer.from(dto.conteudoBase64, 'base64');
    this.conferirConteudo(conteudo);
    const arquivoId = await this.armazenamento.gravar(
      tx,
      escritorioId,
      conteudo,
    );
    await tx.aso.update({ where: { id }, data: { arquivoId } });
    if (linha.arquivoId) {
      await this.armazenamento.apagar(tx, escritorioId, linha.arquivoId);
    }
    await this.auditoria.registrar(tx, ator, 'ALTEROU', 'Aso', id);
    return { arquivoId };
  }

  async anexoConteudo(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<{ conteudo: Buffer; mime: string }> {
    const { escritorioId } = ator;
    const linha = await tx.aso.findFirst({
      where: { id, escritorioId },
      select: { arquivoId: true },
    });
    if (!linha || linha.arquivoId === null) {
      throw new NotFoundException('anexo nao encontrado');
    }
    const conteudo = await this.armazenamento.ler(
      tx,
      escritorioId,
      linha.arquivoId,
    );
    if (conteudo === null) throw new NotFoundException('anexo nao encontrado');
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return {
      conteudo,
      mime: detectarTipo(conteudo) ?? 'application/octet-stream',
    };
  }

  // Mesmas regras de forma do upload de admissao (contrato 3.2), com o 422 da fase 2 para
  // qualquer conteudo rejeitado: vazio, acima de 5 MB ou tipo fora de PDF/JPEG/PNG.
  private conferirConteudo(conteudo: Buffer): void {
    if (conteudo.length === 0) {
      throw new UnprocessableEntityException('arquivo vazio');
    }
    if (conteudo.length > TAMANHO_MAXIMO_ARQUIVO) {
      throw new UnprocessableEntityException('arquivo acima de 5 MB');
    }
    if (detectarTipo(conteudo) === null) {
      throw new UnprocessableEntityException('tipo de arquivo nao aceito');
    }
  }

  private async paraResposta(
    tx: Tx,
    escritorioId: string,
    linha: LinhaAso,
  ): Promise<AsoDto> {
    const corrigidas = await tx.aso.count({
      where: { escritorioId, corrigindoId: linha.id },
    });
    return this.montarDto(escritorioId, linha, corrigidas > 0);
  }

  // Decifragem e validacao de vocabulario num so lugar: ilegiveis explode para o chamador
  // (listar conta e loggeda; obter deixa subir como erro).
  private montarDto(
    escritorioId: string,
    linha: LinhaAso,
    corrigida: boolean,
  ): AsoDto {
    const tipo = linha.tipo as TipoAso;
    if (!TIPOS_ASO.includes(tipo)) {
      throw new Error('tipo fora da lista');
    }
    const resultado = decifrarResultado(
      this.criptografia,
      escritorioId,
      linha.id,
      linha.resultadoCifrada,
    ) as ResultadoAso;
    if (!RESULTADOS_ASO.includes(resultado)) {
      throw new Error('resultado fora da lista');
    }
    const emissor = decifrarEmissor(
      this.criptografia,
      escritorioId,
      linha.id,
      linha.emissorCifrada,
    );
    const observacao = linha.observacaoCifrada
      ? decifrarObservacao(
          this.criptografia,
          escritorioId,
          linha.id,
          linha.observacaoCifrada,
        )
      : null;
    return {
      id: linha.id,
      vinculoId: linha.vinculoId,
      tipo,
      realizadaEm: diaCivil(linha.realizadaEm),
      resultado,
      emissor,
      observacao,
      arquivoId: linha.arquivoId,
      corrigida,
      corrigindoId: linha.corrigindoId,
    };
  }
}
