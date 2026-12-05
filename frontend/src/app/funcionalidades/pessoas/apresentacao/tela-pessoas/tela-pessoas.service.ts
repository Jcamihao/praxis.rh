import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import {
  filtrarAreas,
  type PainelPessoas,
  type SituacaoFiltro,
} from '../../dominio/painel';

/** Estado da tela Pessoas: situação vai à API, busca por nome fica no front. */
@Injectable()
export class TelaPessoasService {
  private readonly carregar = inject(CarregarPainelPessoasUseCase);
  private readonly destruir = inject(DestroyRef);
  private ultima = 0;
  private readonly digitacao = new Subject<string>();

  readonly situacao = signal<SituacaoFiltro>('TODOS');
  readonly busca = signal('');
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelPessoas | null>(null);
  readonly expandida = signal<string | null>(null);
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
    await this.mudarSituacao('TODOS');
  }

  private async atualizar(): Promise<void> {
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
