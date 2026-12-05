import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import type { Pagina } from '../../../../compartilhado/pagina';
import { ListarAdmissoesUseCase } from '../../aplicacao/listar-admissoes.use-case';
import { CarregarIndicadoresAdmissoesUseCase } from '../../aplicacao/carregar-indicadores-admissoes.use-case';
import type { IndicadoresAdmissao } from '../../dominio/indicadores-admissao';
import type { AdmissaoPainel } from '../../dominio/admissao-painel';
import { formatarData } from '../../dominio/formatar-data';
import { pluralizar } from '../../dominio/plural';
import {
  formaStatus,
  rotuloStatus,
  opcoesStatus,
  type StatusAdmissao,
} from '../../dominio/status-admissao';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/**
 * Lista do painel (TELAS-R1 §1.2): hero preto com filtros por estado,
 * indicadores, busca com atraso de 300 ms (uma chamada por pausa), paginação
 * e estados de carregando (esqueleto), vazio, "refine a busca" e erro com
 * tentar de novo.
 */
@Component({
  selector: 'prax-lista-admissoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, RouterLink],
  templateUrl: './tela-lista-admissoes.html',
  styleUrl: './tela-lista-admissoes.scss',
})
export class TelaListaAdmissoes {
  private readonly listar = inject(ListarAdmissoesUseCase);
  private readonly carregarIndicadores = inject(
    CarregarIndicadoresAdmissoesUseCase,
  );
  private readonly destruir = inject(DestroyRef);

  protected readonly limite = 20;
  protected readonly statusOpcoes = opcoesStatus();

  protected readonly filtro = signal<StatusAdmissao | null>(null);
  protected readonly pagina = signal(1);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  private readonly termo = signal('');
  private ultimaRequisicao = 0;
  private readonly dados = signal<
    Pagina<AdmissaoPainel> & { limitado: boolean }
  >({
    itens: [],
    total: 0,
    limitado: false,
  });

  protected readonly itens = computed(() => this.dados().itens);
  protected readonly total = computed(() => this.dados().total);
  protected readonly limitado = computed(() => this.dados().limitado);
  protected readonly temBusca = computed(() => this.termo().trim().length > 0);
  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.limite)),
  );
  /** Indicadores globais (GET /admissoes/indicadores). Null = ainda não carregou ou falhou: mostra traço. */
  protected readonly indicadores = signal<IndicadoresAdmissao | null>(null);
  protected readonly abertas = computed(
    () => this.indicadores()?.abertas ?? '—',
  );
  protected readonly vencendo = computed(
    () => this.indicadores()?.comecamEm7Dias ?? '—',
  );
  protected readonly paraConferir = computed(
    () => this.indicadores()?.paraConferir ?? '—',
  );

  protected readonly rotuloStatus = rotuloStatus;
  protected readonly formatarData = formatarData;
  protected readonly pluralizar = pluralizar;

  private readonly digitacao = new Subject<string>();
  private readonly recarregar = new Subject<void>();

  constructor() {
    this.digitacao
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destruir),
      )
      .subscribe((termo) => {
        this.termo.set(termo);
        this.pagina.set(1);
        void this.procurar();
      });
    this.recarregar.pipe(takeUntilDestroyed(this.destruir)).subscribe(() => {
      void this.procurar();
    });
    void this.procurar();
    void this.atualizarIndicadores();
  }

  private async atualizarIndicadores(): Promise<void> {
    try {
      this.indicadores.set(await this.carregarIndicadores.executar());
    } catch {
      this.indicadores.set(null);
    }
  }

  /** Só a resposta da requisição mais recente vale: a antiga, chegando depois, é descartada. */
  protected async procurar(): Promise<void> {
    const requisicao = ++this.ultimaRequisicao;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const pagina = await this.listar.executar(
        {
          status: this.filtro() ?? undefined,
          pagina: this.pagina(),
          limite: this.limite,
        },
        this.termo(),
      );
      if (requisicao === this.ultimaRequisicao) this.dados.set(pagina);
    } catch {
      if (requisicao === this.ultimaRequisicao) {
        this.erro.set('Não deu para carregar a lista. Tente de novo.');
      }
    } finally {
      if (requisicao === this.ultimaRequisicao) this.carregando.set(false);
    }
  }

  protected formaDoStatus(status: StatusAdmissao): string {
    return formaStatus(status);
  }

  protected aoDigitar(evento: Event): void {
    this.digitacao.next((evento.target as HTMLInputElement).value);
  }

  protected mudarStatus(status: StatusAdmissao | null): void {
    if (this.filtro() === status) return;
    this.filtro.set(status);
    this.pagina.set(1); // trocar o filtro volta para a página 1
    this.recarregar.next();
  }

  protected mudarPagina(destino: number): void {
    if (
      destino < 1 ||
      destino > this.totalPaginas() ||
      destino === this.pagina()
    )
      return;
    this.pagina.set(destino);
    this.recarregar.next();
  }

  protected linkAdmissao(admissao: AdmissaoPainel): string[] {
    return ['/admissoes', admissao.id];
  }
}
