import { computed, inject, Injectable, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import {
  CarregarLinhasUseCase,
  type LinhasComPessoas,
} from '../../aplicacao/carregar-linhas.use-case';
import {
  CalcularCompetenciaUseCase,
  ConsolidarCompetenciaUseCase,
  FecharCompetenciaUseCase,
  ObterCompetenciaUseCase,
} from '../../aplicacao/folha.use-cases';
import {
  dataHoraCurta,
  ehLiquidoNegativo,
  liquidoTotal,
  nomeMes,
  numeroDeLinhasComAviso,
  passosDaCompetencia,
  reais,
  rotuloEstado,
  type Competencia,
  type PassoCompetencia,
} from '../../dominio/folha';

export type AcaoCompetencia = 'consolidar' | 'calcular' | 'fechar';

/** Competência do mês (F2). Só age quando o backend responde; pendências por pessoa não têm leitura (ver relatório). */
@Injectable()
export class TelaFolhaCompetenciaService {
  private readonly obter = inject(ObterCompetenciaUseCase);
  private readonly carregarLinhas = inject(CarregarLinhasUseCase);
  private readonly consolidar = inject(ConsolidarCompetenciaUseCase);
  private readonly calcular = inject(CalcularCompetenciaUseCase);
  private readonly fechar = inject(FecharCompetenciaUseCase);
  private readonly listarEmpresas = inject(ListarEmpresasUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoErro = signal(false);
  readonly ocupado = signal<AcaoCompetencia | null>(null);
  readonly competencia = signal<Competencia | null>(null);
  readonly empresaNome = signal('');
  readonly linhas = signal<LinhasComPessoas | null>(null);

  readonly titulo = computed(() => {
    const c = this.competencia();
    return c ? `${nomeMes(c.mes)} ${c.ano}` : '';
  });
  readonly subtitulo = computed(() => this.empresaNome());
  readonly rotuloEstado = computed(() => {
    const c = this.competencia();
    return c ? rotuloEstado(c.estado) : '';
  });
  readonly passos = computed<PassoCompetencia[]>(() => {
    const c = this.competencia();
    return c ? passosDaCompetencia(c.estado) : [];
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
      await Promise.all([this.carregarEmpresa(), this.carregarTudo()]);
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
      () => this.consolidar.executar(this.competenciaId),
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

  private async executar(
    acao: AcaoCompetencia,
    chamada: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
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
      this.aviso.set(mensagemDeFalha(falha, padrao));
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
    const pagina = await this.listarEmpresas.executar(1, 100);
    this.empresaNome.set(
      pagina.itens.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
    );
  }
}
