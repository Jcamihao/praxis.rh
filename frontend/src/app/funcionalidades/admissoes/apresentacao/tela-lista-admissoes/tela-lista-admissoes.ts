import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import type { Pagina } from '../../../../compartilhado/pagina';
import { ListarAdmissoesUseCase } from '../../aplicacao/listar-admissoes.use-case';
import { CarregarIndicadoresAdmissoesUseCase } from '../../aplicacao/carregar-indicadores-admissoes.use-case';
import { ObterAdmissaoUseCase } from '../../aplicacao/obter-admissao.use-case';
import type { AdmissaoDetalhe } from '../../dominio/admissao-detalhe';
import type { IndicadoresAdmissao } from '../../dominio/indicadores-admissao';
import type { AdmissaoPainel } from '../../dominio/admissao-painel';
import { formatarData } from '../../dominio/formatar-data';
import { pluralizar } from '../../dominio/plural';
import {
  estaAberta,
  rotuloStatus,
  opcoesStatus,
  type StatusAdmissao,
} from '../../dominio/status-admissao';
import { Icone } from '../../../../compartilhado/icone/icone';

type Expansao =
  | { id: string; estado: 'carregando' | 'erro' }
  | { id: string; estado: 'pronta'; dados: AdmissaoDetalhe };

const ROTULOS_FILTRO = {
  abertas: 'Abertas',
  em7: 'Começam em até 7 dias',
  conferir: 'Com documento para conferir',
  atrasadas: 'Atrasadas',
};

@Component({
  selector: 'prax-lista-admissoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, NgTemplateOutlet, RouterLink],
  templateUrl: './tela-lista-admissoes.html',
  styleUrl: './tela-lista-admissoes.scss',
})
export class TelaListaAdmissoes {
  private readonly listar = inject(ListarAdmissoesUseCase);
  private readonly obterAdmissao = inject(ObterAdmissaoUseCase);
  private readonly carregarIndicadores = inject(
    CarregarIndicadoresAdmissoesUseCase,
  );
  private readonly destruir = inject(DestroyRef);
  private readonly rota = inject(ActivatedRoute);
  private readonly filtroInicio = signal<keyof typeof ROTULOS_FILTRO | null>(
    null,
  );

  protected readonly limite = 20;
  protected readonly statusOpcoes = opcoesStatus();

  protected readonly filtro = signal<StatusAdmissao | null>(null);
  protected readonly filtrada = computed(
    () => this.filtro() !== null || this.filtroInicio() !== null,
  );
  protected readonly rotuloFiltroInicio = computed(() => {
    const filtro = this.filtroInicio();
    return filtro ? ROTULOS_FILTRO[filtro] : null;
  });
  protected readonly pagina = signal(1);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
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
  private readonly dadosSemFiltro = signal<Pagina<AdmissaoPainel> | null>(null);
  protected readonly totalGeral = computed(() => this.dadosSemFiltro()?.total);
  private readonly itensSemFiltro = computed(() => {
    const dados = this.dadosSemFiltro();
    return dados && dados.itens.length === dados.total ? dados.itens : null;
  });
  protected readonly subtitulo = computed(() => {
    if (this.carregando() || this.erro()) {
      return 'Admissões de todas as empresas-clientes.';
    }
    const total = this.totalGeral() ?? this.total();
    if (total === 0) return 'Admissões de todas as empresas-clientes.';

    const quantidade = pluralizar(total, 'admissão', 'admissões');
    const itens = this.itensSemFiltro();
    if (!itens) return quantidade;

    const empresas = new Set(itens.map((item) => item.empresaNome)).size;
    return `${quantidade} em ${pluralizar(empresas, 'empresa', 'empresas')}.`;
  });
  protected readonly resumoStatus = computed(() => {
    const itens = this.itensSemFiltro();
    if (!itens) return null;

    const quantidades = new Map<StatusAdmissao, number>();
    for (const item of itens) {
      quantidades.set(item.status, (quantidades.get(item.status) ?? 0) + 1);
    }
    return quantidades;
  });
  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.limite)),
  );
  protected readonly primeiraPosicao = computed(
    () => (this.pagina() - 1) * this.limite + 1,
  );
  protected readonly ultimaPosicao = computed(
    () => this.primeiraPosicao() + this.itens().length - 1,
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
  protected readonly expansao = signal<Expansao | null>(null);
  protected readonly resumoDetalhe = computed(() => {
    const expansao = this.expansao();
    if (expansao?.estado !== 'pronta') return null;

    const { documentos, linksGerados } = expansao.dados;
    const pendentes = documentos
      .filter(
        ({ obrigatorio, status }) =>
          obrigatorio && (status === 'PENDENTE' || status === 'ILEGIVEL'),
      )
      .map(({ tipo, status }) =>
        status === 'ILEGIVEL' ? `${tipo} (ilegível)` : tipo,
      );
    const paraConferir = documentos
      .filter(({ status }) => status === 'ENVIADO')
      .map(({ tipo }) => tipo);

    return {
      pendentes: pendentes.join(', '),
      paraConferir: paraConferir.join(', '),
      linksGerados,
    };
  });

  private readonly recarregar = new Subject<void>();

  constructor() {
    const filtro = this.rota.snapshot.queryParamMap.get('filtro');
    if (
      filtro === 'abertas' ||
      filtro === 'em7' ||
      filtro === 'conferir' ||
      filtro === 'atrasadas'
    )
      this.filtroInicio.set(filtro);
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
    this.expansao.set(null);
    try {
      const pagina = await this.listar.executar(
        {
          status: this.filtro() ?? undefined,
          filtro: this.filtroInicio() ?? undefined,
          pagina: this.pagina(),
          limite: this.limite,
        },
        '',
      );
      if (requisicao === this.ultimaRequisicao) {
        this.dados.set(pagina);
        if (!this.filtrada()) this.dadosSemFiltro.set(pagina);
      }
    } catch {
      if (requisicao === this.ultimaRequisicao) {
        this.erro.set('Não foi possível carregar a lista.');
      }
    } finally {
      if (requisicao === this.ultimaRequisicao) this.carregando.set(false);
    }
  }

  protected fechada(status: StatusAdmissao): boolean {
    return status === 'EXPORTADA' || status === 'CANCELADA';
  }

  protected prazoDestacado(admissao: AdmissaoPainel): boolean {
    return estaAberta(admissao.status) && admissao.diasAteInicio <= 7;
  }

  protected rotuloPrazo({ status, diasAteInicio }: AdmissaoPainel): string {
    if (this.fechada(status)) return '—';
    if (diasAteInicio === 0) return 'hoje';
    return diasAteInicio > 0
      ? `daqui a ${pluralizar(diasAteInicio, 'dia', 'dias')}`
      : `atrasada há ${pluralizar(-diasAteInicio, 'dia', 'dias')}`;
  }

  protected alternarExpansao(id: string): void {
    if (this.expansao()?.id === id) {
      this.expansao.set(null);
      return;
    }
    void this.carregarDetalhe(id);
  }

  protected async carregarDetalhe(id: string): Promise<void> {
    const consulta = { id, estado: 'carregando' } as const;
    this.expansao.set(consulta);
    try {
      const dados = await this.obterAdmissao.executar(id);
      if (this.expansao() === consulta) {
        this.expansao.set({ id, estado: 'pronta', dados });
      }
    } catch {
      if (this.expansao() === consulta) {
        this.expansao.set({ id, estado: 'erro' });
      }
    }
  }

  protected mudarStatus(status: StatusAdmissao | null): void {
    if (this.filtro() === status && !this.filtroInicio()) return;
    this.filtroInicio.set(null);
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
