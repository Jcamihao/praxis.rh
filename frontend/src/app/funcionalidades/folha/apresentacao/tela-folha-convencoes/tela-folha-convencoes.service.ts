import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  AtualizarConvencaoFolhaUseCase,
  CriarConvencaoFolhaUseCase,
  ListarConvencoesFolhaUseCase,
} from '../../aplicacao/convencoes-folha.use-cases';
import {
  convencaoAberta,
  encerrarConvencao,
  FORMULARIO_CONVENCAO_VAZIO,
  montarConvencao,
  type ConvencaoFolha,
  type FormularioConvencao,
} from '../../dominio/convencao-folha';
import { mensagemDeGravacao } from '../mensagem-gravacao';

/** Convenções (F6): lista por empresa, nova convenção e encerramento pela data fim. Cada escrita troca a linha pelo recibo. */
@Injectable()
export class TelaFolhaConvencoesService {
  private readonly listar = inject(ListarConvencoesFolhaUseCase);
  private readonly criar = inject(CriarConvencaoFolhaUseCase);
  private readonly atualizar = inject(AtualizarConvencaoFolhaUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly empresaNome = signal('');
  readonly convencoes = signal<ConvencaoFolha[]>([]);
  readonly estatisticas = computed(() => [
    { valor: String(this.convencoes().length), rotulo: 'convenções' },
    {
      valor: String(this.convencoes().filter(convencaoAberta).length),
      rotulo: 'sem data fim',
      destaque: true,
    },
  ]);

  readonly formulario = signal<FormularioConvencao>(FORMULARIO_CONVENCAO_VAZIO);
  readonly salvando = signal(false);
  readonly erroCriacao = signal<string | null>(null);

  readonly encerrandoId = signal<string | null>(null);
  readonly ateEncerramento = signal('');
  readonly erroEncerramento = signal<string | null>(null);

  private empresaClienteId = '';

  async carregar(empresaClienteId: string): Promise<void> {
    this.empresaClienteId = empresaClienteId;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresaClienteId ||= empresas[0]?.id ?? '';
      this.convencoes.set(await this.listar.executar(this.empresaClienteId));
      this.empresaNome.set(
        empresas.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar as convenções.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  definir(campo: keyof FormularioConvencao, valor: string): void {
    this.formulario.update((f) => ({ ...f, [campo]: valor }));
  }

  async criarConvencao(): Promise<void> {
    const resultado = montarConvencao(this.formulario());
    if (!resultado.ok) {
      this.erroCriacao.set(resultado.erro);
      return;
    }
    this.salvando.set(true);
    this.erroCriacao.set(null);
    try {
      const recibo = await this.criar.executar(
        this.empresaClienteId,
        resultado.valor,
      );
      this.trocar(recibo, true);
      this.formulario.set(FORMULARIO_CONVENCAO_VAZIO);
    } catch (falha) {
      this.erroCriacao.set(
        mensagemDeGravacao(falha, 'Não foi possível salvar a convenção.'),
      );
    } finally {
      this.salvando.set(false);
    }
  }

  abrirEncerramento(convencao: ConvencaoFolha): void {
    this.encerrandoId.set(convencao.id);
    this.ateEncerramento.set('');
    this.erroEncerramento.set(null);
  }

  fecharEncerramento(): void {
    this.encerrandoId.set(null);
  }

  async confirmarEncerramento(
    convencao: ConvencaoFolha,
    ateTexto: string,
  ): Promise<void> {
    this.ateEncerramento.set(ateTexto);
    const resultado = encerrarConvencao(convencao, ateTexto);
    if (!resultado.ok) {
      this.erroEncerramento.set(resultado.erro);
      return;
    }
    this.erroEncerramento.set(null);
    try {
      const recibo = await this.atualizar.executar(
        convencao.id,
        resultado.valor,
      );
      this.trocar(recibo, false);
      this.encerrandoId.set(null);
    } catch (falha) {
      this.erroEncerramento.set(
        mensagemDeGravacao(falha, 'Não foi possível encerrar a convenção.'),
      );
    }
  }

  private trocar(convencao: ConvencaoFolha, nova: boolean): void {
    const outras = this.convencoes().filter((c) => c.id !== convencao.id);
    const lista = nova ? [convencao, ...outras] : [...outras, convencao];
    this.convencoes.set(lista.sort((a, b) => b.de.localeCompare(a.de)));
  }
}
