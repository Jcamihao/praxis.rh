import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DesligamentoProcesso, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { LimiteExportacao } from '../exportacao/limite-exportacao';
import { ModulosService } from '../modulos/modulos.service';
import { diaParaData } from '../ponto/regras/datas-banco';
import { ChecklistsService } from './checklists.service';
import {
  DOSSIE_LINHAS_POR_SECAO,
  gerarCsvDossie,
  linhasDoDossie,
  type DadosDossie,
} from './regras/dossie';
import {
  orientacoesDoMotivo,
  prazoPagamento,
  transicaoDesligamento,
  type DadosProcesso,
  type EstadoDesligamento,
  type MotivoDesligamento,
} from './regras/desligamento';
import { RELOGIO, type Relogio } from './relogio';
import { travarVinculo } from './vinculo-trava';

type Tx = Prisma.TransactionClient;

const LIMITE_PAINEL = 200;
// Uma linha a mais que o teto: a secao sabe que passou do limite e marca TRUNCADO.
const TETO_CONSULTA = DOSSIE_LINHAS_POR_SECAO + 1;
const MOTIVO_SO_ADMIN = 'apenas ADMIN reabre';
const SELECAO_VINCULO = {
  id: true,
  cargo: true,
  dataDesligamento: true,
  dataAdmissao: true,
  empresaClienteId: true,
  empresa: { select: { nome: true } },
  admissaoId: true,
  avisoPrevio: { select: { tipo: true, inicio: true, fim: true } },
} satisfies Prisma.VinculoSelect;

type VinculoDoProcesso = Prisma.VinculoGetPayload<{
  select: typeof SELECAO_VINCULO;
}>;

type ProcessoSincronizado = {
  processo: DesligamentoProcesso;
  vinculo: VinculoDoProcesso;
  checklistId: string;
};

// Bloco H do DP: desligamento assistido por vinculo com fato. O processo nasce sob demanda
// (padrao do calendario E): GET do painel materializa o que falta, sem cron. Reancora quando a
// data do desligamento muda: o processo volta a ABERTO e um checklist novo nasce para a data
// nova. Maquina de estados e prazos vem puros de regras/desligamento.ts.
@Injectable()
export class DesligamentosService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly checklists: ChecklistsService,
    private readonly modulos: ModulosService,
    private readonly limite: LimiteExportacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async painel(
    tx: Tx,
    ator: UsuarioAutenticado,
    empresaId: string,
  ): Promise<{ itens: LinhaPainel[]; truncado: boolean }> {
    await this.confereEmpresa(tx, ator.escritorioId, empresaId);
    const vinculos = await tx.vinculo.findMany({
      where: {
        escritorioId: ator.escritorioId,
        empresaClienteId: empresaId,
        dataDesligamento: { not: null },
      },
      orderBy: { dataDesligamento: 'desc' },
      select: { id: true },
      take: LIMITE_PAINEL + 1,
    });
    const hoje = hojeEmSaoPaulo(this.relogio());
    const itens: LinhaPainel[] = [];
    for (const vinculo of vinculos.slice(0, LIMITE_PAINEL)) {
      const sincronizado = await this.garantirProcesso(
        tx,
        ator.escritorioId,
        vinculo.id,
      );
      itens.push(linhaDoPainel(sincronizado, hoje));
    }
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'DesligamentoProcesso');
    }
    return { itens, truncado: vinculos.length > LIMITE_PAINEL };
  }

  async detalhe(tx: Tx, ator: UsuarioAutenticado, vinculoId: string) {
    const sincronizado = await this.garantirProcesso(
      tx,
      ator.escritorioId,
      vinculoId,
    );
    const { processo, vinculo } = sincronizado;
    const checklist = await this.checklists.resumoDoChecklist(
      tx,
      ator.escritorioId,
      sincronizado.checklistId,
    );
    await this.auditoria.registrar(
      tx,
      ator,
      'LEU',
      'DesligamentoProcesso',
      vinculoId,
    );
    return {
      ...serializarProcesso(sincronizado, hojeEmSaoPaulo(this.relogio())),
      aviso: avisoDoVinculo(vinculo),
      orientacoes: orientacoesDoMotivo(
        processo.motivo as MotivoDesligamento | null,
      ),
      prazoS2299:
        checklist.passos.find((p) => p.codigo === 'ESOCIAL_S2299')?.alvoEm ??
        null,
      checklist,
      documentos: await this.documentosDoVinculo(
        tx,
        ator.escritorioId,
        vinculo.admissaoId,
      ),
      rescisao: await this.rescisaoVisivel(tx, ator.escritorioId, vinculoId),
    };
  }

  // Dossie de referencia: CSV so com ids, datas, tipos e status. Conta antes de qualquer
  // leitura; audita a leitura de ASO (quando houver) e a exportacao do desligamento.
  async dossie(
    tx: Tx,
    ator: UsuarioAutenticado,
    vinculoId: string,
  ): Promise<{ csv: string; nomeArquivo: string }> {
    this.limite.contar(ator.usuarioId, 'DOSSIE_DESLIGAMENTO');
    const sincronizado = await this.garantirProcesso(
      tx,
      ator.escritorioId,
      vinculoId,
    );
    const dados = await this.dadosDoDossie(tx, ator.escritorioId, sincronizado);
    if (dados.asos.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'EXPOROU',
      'DesligamentoProcesso',
      vinculoId,
    );
    return {
      csv: gerarCsvDossie(linhasDoDossie(dados)),
      nomeArquivo: `dossie-${vinculoId}.csv`,
    };
  }

  async definirMotivo(
    tx: Tx,
    ator: UsuarioAutenticado,
    vinculoId: string,
    motivo: MotivoDesligamento | null,
  ) {
    const sincronizado = await this.garantirProcesso(
      tx,
      ator.escritorioId,
      vinculoId,
    );
    if (sincronizado.processo.motivo === motivo) {
      return serializarProcesso(sincronizado, this.hoje());
    }
    const processo = await tx.desligamentoProcesso.update({
      where: chaveDoProcesso(ator.escritorioId, vinculoId),
      data: { motivo },
    });
    await this.registrarAlteracao(tx, ator, vinculoId);
    return serializarProcesso({ ...sincronizado, processo }, this.hoje());
  }

  async definirPagamento(
    tx: Tx,
    ator: UsuarioAutenticado,
    vinculoId: string,
    pagoEm: string | null,
  ) {
    const sincronizado = await this.garantirProcesso(
      tx,
      ator.escritorioId,
      vinculoId,
    );
    const { processo } = sincronizado;
    if (pagoEm !== null && pagoEm < diaCivil(processo.dataFato)) {
      throw new BadRequestException('pagoEm anterior ao desligamento');
    }
    if (pagoEm === null && processo.estado === 'CONCLUIDO') {
      throw new ConflictException(
        'desligamento concluido: reabra para limpar pagamento',
      );
    }
    const atual = processo.pagoEm ? diaCivil(processo.pagoEm) : null;
    if (atual === pagoEm) {
      return serializarProcesso(sincronizado, this.hoje());
    }
    const atualizado = await tx.desligamentoProcesso.update({
      where: chaveDoProcesso(ator.escritorioId, vinculoId),
      data: { pagoEm: pagoEm === null ? null : diaParaData(pagoEm) },
    });
    await this.registrarAlteracao(tx, ator, vinculoId);
    return serializarProcesso(
      { ...sincronizado, processo: atualizado },
      this.hoje(),
    );
  }

  async definirEstado(
    tx: Tx,
    ator: UsuarioAutenticado,
    vinculoId: string,
    estado: EstadoDesligamento,
  ) {
    const sincronizado = await this.garantirProcesso(
      tx,
      ator.escritorioId,
      vinculoId,
    );
    const resultado = transicaoDesligamento(
      dadosDoProcesso(sincronizado.processo),
      estado,
      ator.papel,
      ator.usuarioId,
      this.relogio().toISOString(),
    );
    if (resultado.tipo === 'mesmo') {
      return serializarProcesso(sincronizado, this.hoje());
    }
    if (resultado.tipo === 'proibida') {
      if (resultado.motivo === MOTIVO_SO_ADMIN) {
        throw new ForbiddenException(resultado.motivo);
      }
      throw new ConflictException(resultado.motivo);
    }
    const { dados } = resultado;
    const processo = await tx.desligamentoProcesso.update({
      where: chaveDoProcesso(ator.escritorioId, vinculoId),
      data: {
        estado: dados.estado,
        concluidoEm: dados.concluidoEm ? new Date(dados.concluidoEm) : null,
        concluidoPorId: dados.concluidoPorId,
      },
    });
    await this.registrarAlteracao(tx, ator, vinculoId);
    return serializarProcesso({ ...sincronizado, processo }, this.hoje());
  }

  // Materializa o processo e o checklist do vinculo. Trava a linha do vinculo antes de ler e
  // escrever: dois acessos concorrentes serializam, e o segundo le o que o primeiro gravou.
  async garantirProcesso(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<ProcessoSincronizado> {
    if (!(await travarVinculo(tx, escritorioId, vinculoId))) {
      throw new NotFoundException('nao encontrado');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId },
      select: SELECAO_VINCULO,
    });
    if (!vinculo || vinculo.dataDesligamento === null) {
      throw new NotFoundException('nao encontrado');
    }
    const dataFato = diaCivil(vinculo.dataDesligamento);
    const existente = await tx.desligamentoProcesso.findUnique({
      where: chaveDoProcesso(escritorioId, vinculoId),
    });
    const processo = await this.processoAtualizado(
      tx,
      escritorioId,
      vinculoId,
      dataFato,
      existente,
    );
    const checklistId = await this.checklists.garantirDesligamento(tx, {
      escritorioId,
      empresaClienteId: vinculo.empresaClienteId,
      vinculoId,
      dataFato,
    });
    return { processo, vinculo, checklistId };
  }

  private async processoAtualizado(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    dataFato: string,
    existente: DesligamentoProcesso | null,
  ): Promise<DesligamentoProcesso> {
    if (existente === null) {
      return tx.desligamentoProcesso.create({
        data: {
          escritorioId,
          vinculoId,
          dataFato: diaParaData(dataFato),
          estado: 'ABERTO',
        },
      });
    }
    if (diaCivil(existente.dataFato) === dataFato) return existente;
    return tx.desligamentoProcesso.update({
      where: chaveDoProcesso(escritorioId, vinculoId),
      data: {
        dataFato: diaParaData(dataFato),
        estado: 'ABERTO',
        motivo: null,
        pagoEm: null,
        concluidoEm: null,
        concluidoPorId: null,
      },
    });
  }

  // Leitura do dossie: colunas de conteudo (especie, resultado, observacao, dados) ficam fora
  // dos selects de proposito. Cada consulta tem teto para a secao nunca crescer sem limite.
  private async dadosDoDossie(
    tx: Tx,
    escritorioId: string,
    sincronizado: ProcessoSincronizado,
  ): Promise<DadosDossie> {
    const { processo, vinculo } = sincronizado;
    const vinculoId = vinculo.id;
    const documentos = await this.documentosDoVinculo(
      tx,
      escritorioId,
      vinculo.admissaoId,
    );
    const asos = await tx.aso.findMany({
      where: { escritorioId, vinculoId },
      orderBy: { realizadaEm: 'asc' },
      take: TETO_CONSULTA,
      select: { tipo: true, realizadaEm: true, corrigindoId: true },
    });
    const afastamentos = await tx.afastamento.findMany({
      where: { escritorioId, vinculoId },
      orderBy: { inicio: 'asc' },
      take: TETO_CONSULTA,
      select: { inicio: true, fim: true },
    });
    const ausencias = await tx.ausencia.findMany({
      where: { escritorioId, vinculoId },
      orderBy: { inicio: 'asc' },
      take: TETO_CONSULTA,
      select: { tipo: true, inicio: true, fim: true, situacao: true },
    });
    const checklists = await tx.checklist.findMany({
      where: { escritorioId, OR: filtrosDosChecklists(vinculo) },
      orderBy: { criadoEm: 'asc' },
      take: TETO_CONSULTA,
      select: {
        evento: true,
        passos: {
          orderBy: { alvoEm: 'asc' },
          take: TETO_CONSULTA,
          select: { titulo: true, alvoEm: true, feitoEm: true },
        },
      },
    });
    const consolidacoes = await tx.consolidacaoVinculo.findMany({
      where: { escritorioId, vinculoId },
      orderBy: [
        { competencia: { ano: 'asc' } },
        { competencia: { mes: 'asc' } },
      ],
      take: TETO_CONSULTA,
      select: {
        id: true,
        corrigidoEm: true,
        competencia: { select: { ano: true, mes: true } },
      },
    });
    return {
      fato: {
        dataAdmissao: diaCivil(vinculo.dataAdmissao),
        cargo: vinculo.cargo,
        empresa: vinculo.empresa.nome,
        dataDesligamento: diaCivil(processo.dataFato),
        motivo: processo.motivo,
        aviso: avisoDoVinculo(vinculo),
      },
      documentos,
      asos: asos.map((a) => ({
        tipo: a.tipo,
        realizadaEm: diaCivil(a.realizadaEm),
        corrigindoId: a.corrigindoId,
      })),
      afastamentos: afastamentos.map((a) => ({
        inicio: diaCivil(a.inicio),
        fim: a.fim ? diaCivil(a.fim) : null,
      })),
      ausencias: ausencias.map((a) => ({
        tipo: a.tipo,
        inicio: diaCivil(a.inicio),
        fim: diaCivil(a.fim),
        situacao: a.situacao,
      })),
      checklists: checklists.map((c) => ({
        evento: c.evento,
        passos: c.passos.map((p) => ({
          titulo: p.titulo,
          alvoEm: p.alvoEm ? diaCivil(p.alvoEm) : null,
          feito: p.feitoEm !== null,
        })),
      })),
      consolidacoes: consolidacoes.map((c) => ({
        id: c.id,
        competencia: `${c.competencia.ano}-${String(c.competencia.mes).padStart(2, '0')}`,
        corrigidoEm: c.corrigidoEm ? diaCivil(c.corrigidoEm) : null,
      })),
    };
  }

  private async confereEmpresa(
    tx: Tx,
    escritorioId: string,
    empresaId: string,
  ): Promise<void> {
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: empresaId, escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('nao encontrado');
  }

  private async documentosDoVinculo(
    tx: Tx,
    escritorioId: string,
    admissaoId: string | null,
  ) {
    if (admissaoId === null) return [];
    const documentos = await tx.documentoEnviado.findMany({
      where: { escritorioId, admissaoId },
      select: { id: true, tipo: true, status: true, validade: true },
      orderBy: { tipo: 'asc' },
    });
    return documentos.map((d) => ({
      id: d.id,
      tipo: d.tipo,
      status: d.status,
      validade: d.validade ? diaCivil(d.validade) : null,
    }));
  }

  // Calculo de rescisao so aparece com FOLHA ativa; sem o resultado do calculo (fica na FOLHA).
  private async rescisaoVisivel(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ) {
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA'))) return null;
    const calculo = await tx.rescisaoCalculo.findFirst({
      where: { escritorioId, vinculoId },
      orderBy: { criadoEm: 'desc' },
      select: { id: true, tipo: true, criadoEm: true },
    });
    return calculo
      ? {
          id: calculo.id,
          tipo: calculo.tipo,
          criadoEm: calculo.criadoEm.toISOString(),
        }
      : null;
  }

  private async registrarAlteracao(
    tx: Tx,
    ator: UsuarioAutenticado,
    vinculoId: string,
  ): Promise<void> {
    await this.auditoria.registrar(
      tx,
      ator,
      'ALTEROU',
      'DesligamentoProcesso',
      vinculoId,
    );
  }

  private hoje(): string {
    return hojeEmSaoPaulo(this.relogio());
  }
}

export type LinhaPainel = ReturnType<typeof linhaDoPainel>;

// Checklists do desligamento: os do vinculo e os da admissao que o originou (quando houver).
function filtrosDosChecklists(
  vinculo: VinculoDoProcesso,
): Prisma.ChecklistWhereInput[] {
  const filtros: Prisma.ChecklistWhereInput[] = [{ vinculoId: vinculo.id }];
  if (vinculo.admissaoId !== null) {
    filtros.push({ admissaoId: vinculo.admissaoId });
  }
  return filtros;
}

function chaveDoProcesso(escritorioId: string, vinculoId: string) {
  return { escritorioId_vinculoId: { escritorioId, vinculoId } };
}

function dadosDoProcesso(processo: DesligamentoProcesso): DadosProcesso {
  return {
    estado: processo.estado as EstadoDesligamento,
    pagoEm: processo.pagoEm ? diaCivil(processo.pagoEm) : null,
    concluidoEm: processo.concluidoEm?.toISOString() ?? null,
    concluidoPorId: processo.concluidoPorId,
  };
}

function avisoDoVinculo(vinculo: VinculoDoProcesso) {
  const aviso = vinculo.avisoPrevio;
  if (!aviso) return null;
  return {
    tipo: aviso.tipo,
    inicio: diaCivil(aviso.inicio),
    fim: diaCivil(aviso.fim),
  };
}

function serializarProcesso(sincronizado: ProcessoSincronizado, hoje: string) {
  const { processo, vinculo } = sincronizado;
  const dataFato = diaCivil(processo.dataFato);
  const prazo = prazoPagamento(dataFato);
  const pagoEm = processo.pagoEm ? diaCivil(processo.pagoEm) : null;
  return {
    vinculoId: processo.vinculoId,
    cargo: vinculo.cargo,
    dataFato,
    estado: processo.estado,
    motivo: processo.motivo,
    pagoEm,
    prazoPagamento: prazo,
    vencido: pagoEm === null && hoje > prazo,
    semMotivo: processo.motivo === null,
    concluidoEm: processo.concluidoEm?.toISOString() ?? null,
    concluidoPorId: processo.concluidoPorId,
    checklistId: sincronizado.checklistId,
  };
}

function linhaDoPainel(sincronizado: ProcessoSincronizado, hoje: string) {
  return {
    ...serializarProcesso(sincronizado, hoje),
    aviso: avisoDoVinculo(sincronizado.vinculo),
  };
}
