import { computed, inject, Injectable, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CarregarLinhasUseCase,
  type LinhasComPessoas,
} from '../../aplicacao/carregar-linhas.use-case';
import {
  CalcularCompetenciaUseCase,
  ConsolidarCompetenciaUseCase,
  FecharCompetenciaUseCase,
  AprovarDescontoUseCase,
  CancelarDescontoUseCase,
  LancarAdiantamentoUseCase,
  ListarDescontosUseCase,
  ObterCompetenciaUseCase,
  ProporDescontoUseCase,
  ReabrirCompetenciaUseCase,
} from '../../aplicacao/folha.use-cases';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { brParaIso } from '../../../../compartilhado/data-br';
import {
  PessoasDaFolha,
  type PessoaDaFolha,
} from '../../aplicacao/pessoas-da-folha';
import { ExportarFolhaUseCase } from '../../aplicacao/exportacao-folha.use-case';
import {
  competenciaParaApi,
  nomeDoArquivoExportacao,
  tipoDoArquivoExportacao,
  type FormatoExportacao,
} from '../../dominio/exportacao';
import {
  cartaoDaPessoa,
  temAvisoAjusteTardio,
  type CartaoConferencia,
  type ResumoConsolidacao,
} from '../../dominio/consolidacao';
import { BaixadorArquivo } from '../baixador-arquivo';
import { mensagemDeCalculo } from '../mensagem-folha';
import { formatarCnpj } from '../../../empresas/dominio/empresa';
import {
  dataHoraCurta,
  corEstado,
  centavosDoTexto,
  ehLiquidoNegativo,
  liquidoTotal,
  nomeMes,
  numeroDeLinhasComAviso,
  passosDaCompetencia,
  reais,
  rotuloEstado,
  type Competencia,
  type DescontoFolha,
  type PassoCompetencia,
  type TipoDesconto,
} from '../../dominio/folha';

export type AcaoCompetencia =
  | 'consolidar'
  | 'calcular'
  | 'fechar'
  | 'reabrir'
  | 'adiantamento'
  | 'desconto'
  | 'exportar';
export type ModalCompetencia =
  'reabrir' | 'adiantamento' | 'desconto' | 'exportar' | null;
export type PessoaAdiantamento = { vinculoId: string; nome: string };
type TraduzirFalha = (falha: unknown, padrao: string) => string;

/** Competência do mês (F2). Só age quando o backend responde; pendências por pessoa não têm leitura (ver relatório). */
@Injectable()
export class TelaFolhaCompetenciaService {
  private readonly obter = inject(ObterCompetenciaUseCase);
  private readonly carregarLinhas = inject(CarregarLinhasUseCase);
  private readonly consolidar = inject(ConsolidarCompetenciaUseCase);
  private readonly calcular = inject(CalcularCompetenciaUseCase);
  private readonly fechar = inject(FecharCompetenciaUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly reabrir = inject(ReabrirCompetenciaUseCase);
  private readonly adiantar = inject(LancarAdiantamentoUseCase);
  private readonly exportar = inject(ExportarFolhaUseCase);
  private readonly baixador = inject(BaixadorArquivo);
  private readonly pessoasDaFolha = inject(PessoasDaFolha);
  private readonly listarDescontos = inject(ListarDescontosUseCase);
  private readonly proporDesconto = inject(ProporDescontoUseCase);
  private readonly aprovarDesconto = inject(AprovarDescontoUseCase);
  private readonly cancelarDesconto = inject(CancelarDescontoUseCase);
  private readonly sessao = inject(SessaoStore);

  readonly ehAdmin = this.sessao.ehAdmin;
  readonly descontos = signal<DescontoFolha[]>([]);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoErro = signal(false);
  readonly ocupado = signal<AcaoCompetencia | null>(null);
  readonly competencia = signal<Competencia | null>(null);
  readonly empresaNome = signal('');
  readonly empresaCnpj = signal('');
  readonly modal = signal<ModalCompetencia>(null);
  readonly erroModal = signal<string | null>(null);
  readonly pessoas = signal<PessoaAdiantamento[]>([]);
  readonly linhas = signal<LinhasComPessoas | null>(null);
  /** Resultado da última consolidação feita nesta tela. O servidor não devolve de novo na leitura. */
  readonly resumo = signal<ResumoConsolidacao | null>(null);
  readonly nomesDaFolha = signal<Map<string, PessoaDaFolha>>(new Map());
  readonly avisosConsolidacao = computed(() => this.resumo()?.avisos ?? []);
  readonly temAjusteTardio = computed(() =>
    temAvisoAjusteTardio(this.avisosConsolidacao()),
  );
  readonly cartoesConferir = computed<CartaoConferencia[]>(() => {
    const resumo = this.resumo();
    if (!resumo) return [];
    const nomes = this.nomesDaFolha();
    return resumo.consolidacoes.map((consolidacao) =>
      cartaoDaPessoa(
        consolidacao,
        nomes.get(consolidacao.vinculoId),
        this.empresaNome(),
      ),
    );
  });

  readonly titulo = computed(() => {
    const c = this.competencia();
    return c ? `${nomeMes(c.mes)} ${c.ano}` : '';
  });
  readonly subtitulo = computed(() => {
    const cnpj = this.empresaCnpj();
    return cnpj
      ? `${this.empresaNome()} · CNPJ ${formatarCnpj(cnpj)}`
      : this.empresaNome();
  });
  readonly corEstado = computed(() => {
    const c = this.competencia();
    return c ? corEstado(c.estado) : '';
  });
  readonly podeAdiantar = computed(() => {
    const estado = this.competencia()?.estado;
    return estado === 'CONSOLIDADA' || estado === 'CALCULADA';
  });
  readonly rotuloEstado = computed(() => {
    const c = this.competencia();
    return c ? rotuloEstado(c.estado) : '';
  });
  readonly passos = computed<PassoCompetencia[]>(() => {
    const c = this.competencia();
    return c ? passosDaCompetencia(c.estado, this.temNegativo()) : [];
  });
  readonly temLinhas = computed(() => (this.linhas()?.linhas.length ?? 0) > 0);
  readonly totalLinhas = computed(() => this.linhas()?.linhas.length ?? 0);
  readonly temNegativo = computed(
    () => this.linhas()?.linhas.some(ehLiquidoNegativo) ?? false,
  );
  readonly consolidadoEm = computed(() => {
    const data = this.competencia()?.consolidadaEm;
    return data ? dataHoraCurta(data) : '';
  });
  readonly fechadaEm = computed(() => {
    const data = this.competencia()?.fechadaEm;
    return data ? dataHoraCurta(data) : '';
  });
  readonly calculadaEm = computed(() => {
    const linhas = this.linhas()?.linhas ?? [];
    return linhas.length ? dataHoraCurta(linhas[0]?.calculadaEm ?? '') : '';
  });
  readonly estatisticas = computed(() => {
    const dados = this.linhas();
    if (!dados) return [];
    return [
      { valor: String(dados.linhas.length), rotulo: 'pessoas' },
      { valor: reais(liquidoTotal(dados.linhas)), rotulo: 'líquido total' },
      {
        valor: String(dados.linhas.filter(ehLiquidoNegativo).length),
        rotulo: 'líquido negativo',
        destaque: true,
      },
    ];
  });
  readonly avisosLinhas = computed(() =>
    numeroDeLinhasComAviso(this.linhas()?.linhas ?? []),
  );

  readonly mensagemBloqueio = computed(() => {
    const estado = this.competencia()?.estado;
    if (estado === 'FECHADA')
      return 'Competência fechada. Para mudar, reabra com motivo.';
    return null;
  });

  private empresaClienteId = '';
  private ano = 0;
  private competenciaId = '';

  preparar(empresaClienteId: string, ano: number, competenciaId: string): void {
    this.empresaClienteId = empresaClienteId;
    this.ano = ano;
    this.competenciaId = competenciaId;
  }

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      await Promise.all([
        this.carregarEmpresa(),
        this.carregarTudo(),
        this.carregarDescontos(),
      ]);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar a competência.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  async consolidarAgora(): Promise<void> {
    await this.executar(
      'consolidar',
      async () => {
        this.resumo.set(await this.consolidar.executar(this.competenciaId));
        this.nomesDaFolha.set(await this.carregarNomes());
      },
      'Mês consolidado.',
      'Não foi possível consolidar.',
    );
  }

  async calcularAgora(): Promise<void> {
    await this.executar(
      'calcular',
      () => this.calcular.executar(this.competenciaId),
      'Folha calculada.',
      'Não foi possível calcular.',
      mensagemDeCalculo,
    );
  }

  async fecharAgora(): Promise<void> {
    await this.executar(
      'fechar',
      () => this.fechar.executar(this.competenciaId),
      'Competência fechada.',
      'Não foi possível fechar.',
    );
  }

  abrirModal(modal: Exclude<ModalCompetencia, null>): void {
    this.erroModal.set(null);
    this.modal.set(modal);
    if (modal === 'adiantamento' || modal === 'desconto')
      void this.carregarPessoas();
  }

  fecharModal(): void {
    this.modal.set(null);
  }

  async reabrirAgora(motivo: string): Promise<void> {
    await this.executarNoModal(
      'reabrir',
      async () => {
        await this.reabrir.executar(this.competenciaId, motivo);
        this.resumo.set(null);
      },
      'Competência reaberta.',
      'Não foi possível reabrir.',
    );
  }

  async lancarAdiantamentoAgora(dados: {
    vinculoId: string;
    valor: string;
    dia: string;
  }): Promise<void> {
    const valorCentavos = centavosDoTexto(dados.valor);
    if (!valorCentavos) {
      this.erroModal.set('Informe um valor maior que zero.');
      return;
    }
    await this.executarNoModal(
      'adiantamento',
      () =>
        this.adiantar.executar(this.competenciaId, {
          vinculoId: dados.vinculoId,
          valorCentavos,
          ...(dados.dia ? { diaPlanejado: dados.dia } : {}),
        }),
      'Adiantamento lançado.',
      'Não foi possível lançar o adiantamento.',
    );
  }

  async proporDescontoAgora(dados: {
    vinculoId: string;
    tipo: TipoDesconto;
    valor: string;
    descricao: string;
    data: string;
    referencia: string;
  }): Promise<void> {
    if (this.ocupado()) return;
    const valorCentavos = centavosDoTexto(dados.valor);
    const autorizacaoEm = brParaIso(dados.data);
    const referencia = dados.referencia.trim();
    const descricao = dados.descricao.trim();
    if (!valorCentavos) {
      this.erroModal.set('Informe um valor maior que zero.');
      return;
    }
    if (autorizacaoEm === null) {
      this.erroModal.set('Informe a data da autorização.');
      return;
    }
    if (!referencia) {
      this.erroModal.set('Informe onde está a autorização assinada.');
      return;
    }
    if (dados.tipo === 'OUTROS' && !descricao) {
      this.erroModal.set('Descreva o desconto de outros.');
      return;
    }
    await this.executarNoModal(
      'desconto',
      async () => {
        await this.proporDesconto.executar({
          competenciaId: this.competenciaId,
          vinculoId: dados.vinculoId,
          tipo: dados.tipo,
          valorCentavos,
          autorizacaoEm,
          autorizacaoRef: referencia,
          ...(dados.tipo === 'OUTROS' ? { descricao } : {}),
        });
        await this.atualizarDescontos();
      },
      'Desconto proposto.',
      'Não foi possível propor o desconto.',
    );
  }

  async aprovarDescontoAgora(descontoId: string): Promise<void> {
    if (this.ocupado()) return;
    await this.executar(
      'desconto',
      async () => {
        await this.aprovarDesconto.executar(descontoId);
        await this.atualizarDescontos();
      },
      'Desconto aprovado.',
      'Não foi possível aprovar o desconto.',
    );
  }

  async cancelarDescontoAgora(descontoId: string): Promise<void> {
    if (this.ocupado()) return;
    await this.executar(
      'desconto',
      async () => {
        await this.cancelarDesconto.executar(descontoId);
        await this.atualizarDescontos();
      },
      'Desconto cancelado.',
      'Não foi possível cancelar o desconto.',
    );
  }

  async exportarAgora(formato: FormatoExportacao): Promise<void> {
    const competencia = this.competencia();
    if (!competencia) return;
    this.ocupado.set('exportar');
    this.erroModal.set(null);
    try {
      const arquivos = await this.exportar.executar({
        empresaClienteId: competencia.empresaClienteId,
        competencia: competenciaParaApi(competencia.ano, competencia.mes),
      });
      this.baixador.baixar(
        arquivos[formato],
        nomeDoArquivoExportacao(competencia.ano, competencia.mes, formato),
        tipoDoArquivoExportacao(formato),
      );
    } catch (falha) {
      this.erroModal.set(
        mensagemDeErro(falha, 'Não foi possível exportar a competência.'),
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  private async executarNoModal(
    acao: AcaoCompetencia,
    chamada: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
  ): Promise<void> {
    this.ocupado.set(acao);
    this.erroModal.set(null);
    try {
      await chamada();
      this.modal.set(null);
      await this.carregarTudo();
      this.avisoErro.set(false);
      this.aviso.set(sucesso);
    } catch (falha) {
      this.erroModal.set(mensagemDeFalha(falha, padrao));
    } finally {
      this.ocupado.set(null);
    }
  }

  private async carregarNomes(): Promise<Map<string, PessoaDaFolha>> {
    try {
      return await this.pessoasDaFolha.porVinculo();
    } catch {
      return new Map();
    }
  }

  private async carregarDescontos(): Promise<void> {
    this.descontos.set(await this.listarDescontos.executar(this.competenciaId));
  }

  // Depois da gravacao: falha ao reler a lista nao pode virar "nao foi possivel" (ja gravou).
  private async atualizarDescontos(): Promise<void> {
    try {
      await this.carregarDescontos();
    } catch {
      /* a lista fica como estava; a proxima carga corrige */
    }
  }

  private async carregarPessoas(): Promise<void> {
    const porVinculo = await this.pessoasDaFolha.porVinculo();
    this.pessoas.set(
      [...porVinculo].map(([vinculoId, pessoa]) => ({
        vinculoId,
        nome: pessoa.nome,
      })),
    );
  }

  private async executar(
    acao: AcaoCompetencia,
    chamada: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
    traduzirFalha: TraduzirFalha = mensagemDeFalha,
  ): Promise<void> {
    this.ocupado.set(acao);
    this.aviso.set(null);
    try {
      await chamada();
      await this.carregarTudo();
      this.avisoErro.set(false);
      this.aviso.set(sucesso);
    } catch (falha) {
      this.avisoErro.set(true);
      this.aviso.set(traduzirFalha(falha, padrao));
    } finally {
      this.ocupado.set(null);
    }
  }

  private async carregarTudo(): Promise<void> {
    const competencia = await this.obter.executar(
      this.empresaClienteId,
      this.ano,
      this.competenciaId,
    );
    this.competencia.set(competencia);
    const temCalculo =
      competencia.estado === 'CALCULADA' || competencia.estado === 'FECHADA';
    this.linhas.set(
      temCalculo
        ? await this.carregarLinhas.executar(this.competenciaId)
        : null,
    );
  }

  private async carregarEmpresa(): Promise<void> {
    const empresas = await this.listarEmpresas.executar();
    const empresa = empresas.find((e) => e.id === this.empresaClienteId);
    this.empresaNome.set(empresa?.nome ?? '');
    this.empresaCnpj.set(empresa?.cnpj ?? '');
  }
}
