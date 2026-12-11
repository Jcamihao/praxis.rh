import { computed, inject, Injectable, NgZone, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { hojeIsoSaoPaulo } from '../../../../compartilhado/dominio/data-sao-paulo';
import {
  ApagarFeriadoPontoUseCase,
  CriarFeriadoPontoUseCase,
  ListarFeriadosPontoUseCase,
} from '../../aplicacao/configuracao-ponto.use-cases';
import type { FeriadoPonto } from '../../dominio/ponto';

export type AvisoToast = { texto: string; desfazer: (() => void) | null };

/**
 * Estado da tela de Feriados (Rodada 3): tela própria do ponto, com abas por ano.
 * As abas trazem o ano corrente e o próximo; uma data de outro ano entra na aba dela
 * (a referência pula para o ano da data ao adicionar).
 */
@Injectable()
export class TelaFeriadosService {
  private readonly listar = inject(ListarFeriadosPontoUseCase);
  private readonly criar = inject(CriarFeriadoPontoUseCase);
  private readonly apagar = inject(ApagarFeriadoPontoUseCase);
  private readonly zona = inject(NgZone);
  private ultima = 0;
  private temporizadorToast: ReturnType<typeof setTimeout> | undefined;

  readonly anos = signal<number[]>([]);
  readonly ano = signal(0);
  /** Lista por ano carregado. Ano ausente = ainda não carregado (ou a leitura falhou). */
  readonly listas = signal<Record<number, FeriadoPonto[]>>({});
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly ocupado = signal(false);
  readonly erroForm = signal<string | null>(null);
  readonly toast = signal<AvisoToast | null>(null);

  /** Feriados da aba ativa, em ordem de data; null enquanto o ano não está carregado. */
  readonly feriadosAno = computed(() => {
    const lista = this.listas()[this.ano()];
    return lista ? [...lista].sort((a, b) => a.dia.localeCompare(b.dia)) : null;
  });
  readonly carregandoAno = computed(
    () => this.feriadosAno() === null && !this.erro(),
  );
  /** Tudo o que já foi carregado, usado para recusar data repetida como na referência. */
  readonly todos = computed(() =>
    Object.values(this.listas()).flatMap((lista) => lista),
  );

  iniciar(): Promise<void> {
    const atual = Number(hojeIsoSaoPaulo().slice(0, 4));
    this.anos.set([atual, atual + 1]);
    this.ano.set(atual);
    return this.carregar([atual, atual + 1]);
  }

  tentarDeNovo(): Promise<void> {
    return this.carregar(
      this.anos().length
        ? [...this.anos()]
        : [Number(hojeIsoSaoPaulo().slice(0, 4))],
    );
  }

  mudarAno(ano: number): void {
    if (this.ano() === ano) return;
    this.ano.set(ano);
    this.erroForm.set(null);
    if (this.listas()[ano] === undefined) void this.carregar([ano]);
  }

  /** "15 datas." da seção 01; vazio enquanto o ano não foi carregado. */
  contagem(ano: number): string {
    const lista = this.listas()[ano];
    if (lista === undefined) return '';
    return `${lista.length} ${lista.length === 1 ? 'data' : 'datas'}.`;
  }

  /** Contagem da aba (só o número, como nas FilterTabs do kit). */
  contagemAba(ano: number): string {
    const lista = this.listas()[ano];
    return lista === undefined ? '' : String(lista.length);
  }

  adicionar(feriado: { dia: string; nome: string }): Promise<boolean> {
    const anoNovo = Number(feriado.dia.slice(0, 4));
    return this.executar(
      () => this.criar.executar(feriado),
      'Feriado adicionado.',
      'Não deu para adicionar o feriado. Tente de novo.',
      [anoNovo],
      () => {
        // A referência troca para o ano da data recém-criada.
        if (!this.anos().includes(anoNovo)) {
          this.anos.update((anos) => [...anos, anoNovo].sort((a, b) => a - b));
        }
        this.ano.set(anoNovo);
      },
    );
  }

  /** Remove o feriado e oferece Desfazer, que o cadastra de novo. */
  remover(feriado: FeriadoPonto): Promise<boolean> {
    const ano = Number(feriado.dia.slice(0, 4));
    return this.executar(
      () => this.apagar.executar(feriado.id),
      'Feriado removido.',
      'Não deu para remover o feriado. Tente de novo.',
      [ano],
      undefined,
      () => {
        this.toast.set(null);
        void this.executar(
          () => this.criar.executar({ dia: feriado.dia, nome: feriado.nome }),
          'Feriado de volta.',
          'Não deu para desfazer. Tente de novo.',
          [ano],
        );
      },
    );
  }

  fecharToast(): void {
    this.toast.set(null);
  }

  /** Executa uma escrita, recarrega os anos afetados e avisa; erros vão para erroForm. */
  private async executar(
    acao: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
    recarregarAnos: number[],
    depois?: () => void,
    desfazer: (() => void) | null = null,
  ): Promise<boolean> {
    if (this.ocupado()) return false;
    this.ocupado.set(true);
    this.erroForm.set(null);
    try {
      await acao();
      depois?.();
      await this.carregar(recarregarAnos);
      this.mostrarToast(sucesso, desfazer);
      return true;
    } catch (falha) {
      this.erroForm.set(mensagemDeFalha(falha, padrao));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  private async carregar(novosAnos: number[]): Promise<void> {
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    const resultados = await Promise.allSettled(
      novosAnos.map((ano) => this.listar.executar(ano)),
    );
    if (requisicao !== this.ultima) return;
    const listas = { ...this.listas() };
    let falha: unknown = null;
    resultados.forEach((resultado, indice) => {
      if (resultado.status === 'fulfilled') {
        listas[novosAnos[indice]] = resultado.value;
      } else {
        delete listas[novosAnos[indice]];
        falha ??= resultado.reason;
      }
    });
    this.listas.set(listas);
    // Só o ano visível define o erro da tela: a outra aba pode ser lida depois, ao abrir.
    if (listas[this.ano()] === undefined) {
      this.erro.set(
        mensagemDeErro(
          falha,
          'Não deu para carregar os feriados. Tente de novo.',
        ),
      );
    }
    this.carregando.set(false);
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
