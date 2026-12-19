import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CarregarLinhasUseCase,
  type LinhaComPessoa,
} from '../../aplicacao/carregar-linhas.use-case';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { ObterCompetenciaUseCase } from '../../aplicacao/folha.use-cases';
import {
  ehLiquidoNegativo,
  totaisDasLinhas,
  liquidoTotal,
  nomeMes,
  numeroDeLinhasComAviso,
  reais,
  type Competencia,
  type VerbaFolha,
} from '../../dominio/folha';
import { origensDaVerbaNaTela, type OrigemNaTela } from '../../dominio/origens';

/** Linhas da competência (F3): uma por pessoa, com as verbas abertas pela linha. O holerite abre na F4. */
@Injectable()
export class TelaFolhaLinhasService {
  private readonly obter = inject(ObterCompetenciaUseCase);
  private readonly carregarLinhas = inject(CarregarLinhasUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly sessao = inject(SessaoStore);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly abertaId = signal<string | null>(null);
  readonly competencia = signal<Competencia | null>(null);
  readonly empresaNome = signal('');
  readonly linhas = signal<LinhaComPessoa[]>([]);

  readonly titulo = computed(() => {
    const c = this.competencia();
    return c ? `${nomeMes(c.mes)} ${c.ano}` : '';
  });
  readonly subtitulo = computed(() => {
    const c = this.competencia();
    if (!c) return '';
    return `${nomeMes(c.mes)} ${c.ano} · ${this.empresaNome()}`;
  });
  readonly totais = computed(() => totaisDasLinhas(this.linhas()));
  readonly semLinhas = computed(() => this.linhas().length === 0);
  readonly temNegativo = computed(() => this.linhas().some(ehLiquidoNegativo));
  readonly estatisticas = computed(() => [
    { valor: String(this.linhas().length), rotulo: 'pessoas' },
    { valor: reais(liquidoTotal(this.linhas())), rotulo: 'líquido' },
    {
      valor: String(numeroDeLinhasComAviso(this.linhas())),
      rotulo: 'avisos',
      destaque: true,
    },
  ]);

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
      const [competencia, empresas] = await Promise.all([
        this.obter.executar(
          this.empresaClienteId,
          this.ano,
          this.competenciaId,
        ),
        this.listarEmpresas.executar(),
      ]);
      this.competencia.set(competencia);
      this.empresaNome.set(
        empresas.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
      const dados = await this.carregarLinhas.executar(this.competenciaId);
      this.linhas.set(dados.linhas);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar as linhas.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  /** "De onde vem" de uma verba. Sem origens, lista vazia (a seção não aparece). */
  origensDaVerba(verba: VerbaFolha): OrigemNaTela[] {
    return origensDaVerbaNaTela(verba.origens, this.sessao.temModulo('DP'));
  }

  alternar(linhaId: string): void {
    this.abertaId.set(this.abertaId() === linhaId ? null : linhaId);
  }
}
