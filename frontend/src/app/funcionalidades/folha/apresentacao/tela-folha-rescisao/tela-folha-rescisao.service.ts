import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import {
  GravarRescisaoUseCase,
  SimularRescisaoUseCase,
} from '../../aplicacao/rescisao.use-cases';
import { reais } from '../../dominio/folha';
import {
  FORMULARIO_RESCISAO_VAZIO,
  linhasDaRescisao,
  montarCorpoRescisao,
  type CorpoRescisao,
  type FormularioRescisao,
  type LinhaVerbaRescisao,
  type ReciboRescisao,
  type ResultadoRescisao,
} from '../../dominio/rescisao';
import { mensagemDeGravacao } from '../mensagem-gravacao';

export type OpcaoPessoaRescisao = { vinculoId: string; rotulo: string };

/** Rescisão (F8): simula sem gravar; grava só o cálculo. Não desliga a pessoa (isso é de Pessoas). */
@Injectable()
export class TelaFolhaRescisaoService {
  private readonly simular = inject(SimularRescisaoUseCase);
  private readonly gravar = inject(GravarRescisaoUseCase);
  private readonly painel = inject(CarregarPainelPessoasUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly empresaNome = signal('');
  readonly pessoas = signal<OpcaoPessoaRescisao[]>([]);
  readonly formulario = signal<FormularioRescisao>(FORMULARIO_RESCISAO_VAZIO);
  readonly erroFormulario = signal<string | null>(null);
  readonly erroCalculo = signal<string | null>(null);
  readonly ocupado = signal<'simular' | 'gravar' | null>(null);
  readonly resultado = signal<ResultadoRescisao | null>(null);
  readonly gravado = signal<ReciboRescisao | null>(null);

  readonly subtitulo = computed(() => this.empresaNome());
  readonly linhas = computed<LinhaVerbaRescisao[]>(() => {
    const r = this.resultado();
    return r ? linhasDaRescisao(r) : [];
  });
  readonly liquido = computed(() => reais(this.resultado()?.liquido ?? 0));
  readonly multa = computed(() => reais(this.resultado()?.multaFgts40 ?? 0));

  private empresaClienteId = '';

  preparar(empresaClienteId: string): void {
    this.empresaClienteId = empresaClienteId;
  }

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresaClienteId ||= empresas[0]?.id ?? '';
      const painel = await this.painel.executar({
        situacao: 'TODOS',
        empresaClienteId: this.empresaClienteId,
      });
      this.empresaNome.set(
        empresas.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
      this.pessoas.set(
        painel.areas
          .flatMap((area) => area.itens)
          .map((p) => ({
            vinculoId: p.vinculoId,
            rotulo: `${p.nome} · ${p.cargo}`,
          })),
      );
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar a rescisão.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  definir<K extends keyof FormularioRescisao>(
    campo: K,
    valor: FormularioRescisao[K],
  ): void {
    this.formulario.update((f) => ({ ...f, [campo]: valor }));
    this.resultado.set(null);
    this.gravado.set(null);
    this.erroFormulario.set(null);
    this.erroCalculo.set(null);
  }

  async simularAgora(): Promise<void> {
    const corpo = this.corpoValido();
    if (!corpo) return;
    await this.executar(
      'simular',
      async () => {
        this.resultado.set(await this.simular.executar(corpo));
      },
      'Não foi possível simular a rescisão.',
    );
  }

  async gravarAgora(): Promise<void> {
    const corpo = this.corpoValido();
    if (!corpo) return;
    await this.executar(
      'gravar',
      async () => {
        const recibo = await this.gravar.executar(corpo);
        this.gravado.set(recibo);
        this.resultado.set(recibo.resultado);
      },
      'Não foi possível gravar o cálculo.',
    );
  }

  private corpoValido(): CorpoRescisao | null {
    const resultado = montarCorpoRescisao(this.formulario());
    if (!resultado.ok) {
      this.erroFormulario.set(resultado.erro);
      return null;
    }
    this.erroFormulario.set(null);
    return resultado.valor;
  }

  private async executar(
    acao: 'simular' | 'gravar',
    operacao: () => Promise<void>,
    padrao: string,
  ): Promise<void> {
    this.ocupado.set(acao);
    this.erroCalculo.set(null);
    try {
      await operacao();
    } catch (falha) {
      this.erroCalculo.set(mensagemDeGravacao(falha, padrao));
    } finally {
      this.ocupado.set(null);
    }
  }
}
