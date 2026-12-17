import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarDocumentosVencendoUseCase } from '../../aplicacao/listar-documentos-vencendo.use-case';
import {
  filtrarAreas,
  type PainelPessoas,
  type SituacaoFiltro,
} from '../../dominio/painel';
import type {
  DiasVencendo,
  ListaDocumentosVencendo,
} from '../../dominio/documentos-vencendo';

/** Estado da tela Pessoas: situação vai à API, busca por nome fica no front. */
@Injectable()
export class TelaPessoasService {
  private readonly carregar = inject(CarregarPainelPessoasUseCase);
  private readonly destruir = inject(DestroyRef);
  private readonly injetor = inject(Injector);
  private ultima = 0;
  private ultimaVencendo = 0;
  private readonly digitacao = new Subject<string>();

  readonly situacao = signal<SituacaoFiltro>('TODOS');
  readonly busca = signal('');
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelPessoas | null>(null);
  readonly expandida = signal<string | null>(null);
  /** Filtro "Vencendo em": quando escolhido, a lista mostra os documentos e não o painel. */
  readonly vencendoEm = signal<DiasVencendo | null>(null);
  readonly vencendo = signal<ListaDocumentosVencendo | null>(null);
  readonly carregandoVencendo = signal(false);
  readonly erroVencendo = signal<string | null>(null);
  readonly areas = computed(() => {
    const painel = this.painel();
    return painel ? filtrarAreas(painel.areas, this.busca()) : [];
  });

  constructor() {
    this.digitacao
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destruir),
      )
      .subscribe((termo) => {
        this.busca.set(termo);
        this.expandida.set(null);
      });
  }

  async iniciar(
    situacao: SituacaoFiltro,
    expandida: string | null = null,
  ): Promise<void> {
    this.situacao.set(situacao);
    this.expandida.set(expandida);
    await this.atualizar();
  }

  async mudarSituacao(situacao: SituacaoFiltro): Promise<void> {
    if (this.situacao() === situacao) return;
    this.situacao.set(situacao);
    this.expandida.set(null);
    await this.atualizar();
  }

  digitar(termo: string): void {
    this.digitacao.next(termo);
  }

  alternar(vinculoId: string): void {
    this.expandida.set(this.expandida() === vinculoId ? null : vinculoId);
  }

  async limparFiltros(): Promise<void> {
    this.busca.set('');
    this.vencendoEm.set(null);
    await this.mudarSituacao('TODOS');
  }

  /**
   * Escolhe o prazo do filtro "Vencendo em". O caso de uso só é resolvido aqui (sob demanda):
   * a lista de vencendo não existe enquanto o filtro não é usado.
   */
  async filtrarVencendo(dias: DiasVencendo): Promise<void> {
    this.vencendoEm.set(dias);
    this.vencendo.set(null);
    this.erroVencendo.set(null);
    await this.carregarVencendo(dias);
  }

  async recarregarVencendo(): Promise<void> {
    const dias = this.vencendoEm();
    if (dias !== null) await this.carregarVencendo(dias);
  }

  private async carregarVencendo(dias: DiasVencendo): Promise<void> {
    const requisicao = ++this.ultimaVencendo;
    this.carregandoVencendo.set(true);
    this.erroVencendo.set(null);
    try {
      const listar = this.injetor.get(ListarDocumentosVencendoUseCase);
      const lista = await listar.executar(dias);
      if (requisicao === this.ultimaVencendo) this.vencendo.set(lista);
    } catch (falha) {
      if (requisicao === this.ultimaVencendo) {
        this.erroVencendo.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar os documentos que vencem. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultimaVencendo) {
        this.carregandoVencendo.set(false);
      }
    }
  }

  private async atualizar(): Promise<void> {
    this.vencendoEm.set(null);
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const painel = await this.carregar.executar({
        situacao: this.situacao(),
      });
      if (requisicao === this.ultima) this.painel.set(painel);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar as pessoas. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }
}
