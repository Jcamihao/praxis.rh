import { computed, inject, Injectable, NgZone, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import { GravarMarcacaoPontoUseCase } from '../../aplicacao/acoes-ponto.use-cases';
import {
  CarregarPontoPessoaUseCase,
  type PainelPontoPessoa,
} from '../../aplicacao/carregar-ponto-pessoa.use-case';
import {
  ApagarAjusteBancoUseCase,
  ApagarFeriadoPontoUseCase,
  CriarAjusteBancoUseCase,
  CriarFeriadoPontoUseCase,
  ListarFeriadosPontoUseCase,
  SalvarJornadaPontoUseCase,
} from '../../aplicacao/configuracao-ponto.use-cases';
import { montarLinhasMes } from '../../dominio/mes-ponto';
import {
  mesAtualSaoPaulo,
  somarMes,
  type AjustePonto,
  type Batidas,
  type FeriadoPonto,
  type JornadaPonto,
} from '../../dominio/ponto';

export type AbaPonto = 'mes' | 'banco' | 'jornada' | 'feriados';
export type AvisoToast = { texto: string; desfazer: (() => void) | null };

/** Estado da tela de uma pessoa no ponto. O mês vai na consulta; o resto é orquestração dos use-cases. */
@Injectable()
export class TelaPontoPessoaService {
  private readonly carregar = inject(CarregarPontoPessoaUseCase);
  private readonly pessoas = inject(CarregarPainelPessoasUseCase);
  private readonly gravar = inject(GravarMarcacaoPontoUseCase);
  private readonly salvarJornadaUc = inject(SalvarJornadaPontoUseCase);
  private readonly criarAjuste = inject(CriarAjusteBancoUseCase);
  private readonly apagarAjuste = inject(ApagarAjusteBancoUseCase);
  private readonly listarFeriados = inject(ListarFeriadosPontoUseCase);
  private readonly criarFeriado = inject(CriarFeriadoPontoUseCase);
  private readonly apagarFeriado = inject(ApagarFeriadoPontoUseCase);
  private readonly zona = inject(NgZone);
  private ultima = 0;
  private ultimaFeriados = 0;
  private temporizadorToast: ReturnType<typeof setTimeout> | undefined;

  readonly vinculoId = signal('');
  readonly nome = signal('');
  readonly cargo = signal('');
  readonly mes = signal(mesAtualSaoPaulo(new Date()));
  readonly aba = signal<AbaPonto>('mes');
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelPontoPessoa | null>(null);
  readonly ocupado = signal(false);
  readonly toast = signal<AvisoToast | null>(null);
  readonly erroForm = signal<string | null>(null);
  /** Dia (AAAA-MM-DD) com o diálogo de ajuste de batidas aberto. */
  readonly diaParaAjustar = signal<string | null>(null);
  /** Ajuste de banco que espera a confirmação para ser apagado. */
  readonly ajusteParaApagar = signal<AjustePonto | null>(null);
  readonly anoFeriados = signal(Number(this.mes().slice(0, 4)));
  readonly feriadosAno = signal<FeriadoPonto[] | null>(null);
  readonly erroFeriados = signal<string | null>(null);

  readonly linhasMes = computed(() => {
    const painel = this.painel();
    return painel ? montarLinhasMes(this.mes(), painel) : [];
  });

  async iniciar(vinculoId: string): Promise<void> {
    this.vinculoId.set(vinculoId);
    const pessoas = await this.pessoas
      .executar({ situacao: 'TODOS' })
      .catch(() => null);
    const achada = pessoas?.areas
      .flatMap((area) => area.itens)
      .find((pessoa) => pessoa.vinculoId === vinculoId);
    this.nome.set(achada?.nome ?? 'Pessoa');
    this.cargo.set(achada?.cargo ?? '');
    await this.atualizar();
  }

  abrirAba(aba: AbaPonto): void {
    this.aba.set(aba);
    this.erroForm.set(null);
    if (aba === 'feriados') void this.atualizarFeriados();
  }

  async mudarMes(delta: number): Promise<void> {
    this.mes.set(somarMes(this.mes(), delta));
    await this.atualizar();
  }

  async mudarAno(delta: number): Promise<void> {
    this.anoFeriados.update((ano) => ano + delta);
    await this.atualizarFeriados();
  }

  async atualizar(): Promise<void> {
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const painel = await this.carregar.executar(this.vinculoId(), this.mes());
      if (requisicao === this.ultima) this.painel.set(painel);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar o ponto desta pessoa. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }

  async atualizarFeriados(): Promise<void> {
    const requisicao = ++this.ultimaFeriados;
    this.erroFeriados.set(null);
    try {
      const lista = await this.listarFeriados.executar(this.anoFeriados());
      if (requisicao === this.ultimaFeriados) this.feriadosAno.set(lista);
    } catch (falha) {
      if (requisicao === this.ultimaFeriados) {
        this.feriadosAno.set(null);
        this.erroFeriados.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar os feriados. Tente de novo.',
          ),
        );
      }
    }
  }

  /** Executa uma escrita, recarrega o mês e avisa; erros do formulário ficam em erroForm. */
  async executar(
    acao: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
    desfazer: (() => void) | null = null,
  ): Promise<boolean> {
    if (this.ocupado()) return false;
    this.ocupado.set(true);
    this.erroForm.set(null);
    try {
      await acao();
      await this.atualizar();
      if (this.aba() === 'feriados') await this.atualizarFeriados();
      this.mostrarToast(sucesso, desfazer);
      return true;
    } catch (falha) {
      this.erroForm.set(mensagemDeFalha(falha, padrao));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  abrirAjusteDeBatidas(dia: string): void {
    this.erroForm.set(null);
    this.diaParaAjustar.set(dia);
  }

  fecharAjusteDeBatidas(): void {
    this.diaParaAjustar.set(null);
    this.erroForm.set(null);
  }

  async gravarBatidas(
    batidas: Batidas & { observacao?: string },
  ): Promise<void> {
    const dia = this.diaParaAjustar();
    if (!dia) return;
    const ok = await this.executar(
      () => this.gravar.executar(this.vinculoId(), dia, batidas),
      'Batidas salvas.',
      'Não deu para salvar as batidas. Tente de novo.',
    );
    if (ok) this.diaParaAjustar.set(null);
  }

  salvarJornada(jornada: JornadaPonto): Promise<boolean> {
    return this.executar(
      () => this.salvarJornadaUc.executar(this.vinculoId(), jornada),
      'Jornada salva.',
      'Não deu para salvar a jornada. Tente de novo.',
    );
  }

  lancarAjuste(ajuste: {
    dia: string;
    minutos: number;
    motivo: string;
  }): Promise<boolean> {
    return this.executar(
      () => this.criarAjuste.executar(this.vinculoId(), ajuste),
      'Ajuste lançado.',
      'Não deu para lançar o ajuste. Tente de novo.',
    );
  }

  pedirParaApagarAjuste(ajuste: AjustePonto): void {
    this.erroForm.set(null);
    this.ajusteParaApagar.set(ajuste);
  }

  cancelarApagarAjuste(): void {
    this.ajusteParaApagar.set(null);
    this.erroForm.set(null);
  }

  async confirmarApagarAjuste(): Promise<void> {
    const ajuste = this.ajusteParaApagar();
    if (!ajuste) return;
    const ok = await this.executar(
      () => this.apagarAjuste.executar(this.vinculoId(), ajuste.id),
      'Ajuste apagado.',
      'Não deu para apagar o ajuste. Tente de novo.',
    );
    if (ok) this.ajusteParaApagar.set(null);
  }

  adicionarFeriado(feriado: { dia: string; nome: string }): Promise<boolean> {
    return this.executar(
      () => this.criarFeriado.executar(feriado),
      'Feriado adicionado.',
      'Não deu para adicionar o feriado. Tente de novo.',
    );
  }

  /** Remove o feriado e oferece Desfazer, que o cadastra de novo. */
  removerFeriado(feriado: FeriadoPonto): Promise<boolean> {
    return this.executar(
      () => this.apagarFeriado.executar(feriado.id),
      'Feriado removido.',
      'Não deu para remover o feriado. Tente de novo.',
      () => {
        this.toast.set(null);
        void this.executar(
          () =>
            this.criarFeriado.executar({
              dia: feriado.dia,
              nome: feriado.nome,
            }),
          'Feriado de volta.',
          'Não deu para desfazer. Tente de novo.',
        );
      },
    );
  }

  fecharToast(): void {
    this.toast.set(null);
  }

  private mostrarToast(texto: string, desfazer: (() => void) | null): void {
    clearTimeout(this.temporizadorToast);
    this.toast.set({ texto, desfazer });
    // Fora da zona: o prazo do toast não deve segurar a estabilidade da tela (nem os testes).
    this.zona.runOutsideAngular(() => {
      this.temporizadorToast = setTimeout(() => this.toast.set(null), 3600);
    });
  }
}
