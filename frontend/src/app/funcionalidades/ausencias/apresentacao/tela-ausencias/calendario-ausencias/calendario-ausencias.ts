import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { formatarPeriodoIso } from '../../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../../compartilhado/rotulo-tipo-ausencia';
import { LARGURA_MINIMA_ROTULO_PX } from '../../../dominio/ausencias';
import { periodoCurto } from '../rotulos-ausencias';
import type { BarraGantt, LinhaGantt, Marca } from '../../../dominio/ausencias';

/** Calendário de 49 dias (gantt): barra preta é aprovada, borda azul é pedido. */
@Component({
  selector: 'prax-calendario-ausencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendario-ausencias.html',
  styleUrl: './calendario-ausencias.scss',
})
export class CalendarioAusencias {
  readonly linhas = input.required<LinhaGantt[]>();
  readonly marcas = input.required<Marca[]>();
  readonly hojePct = input<number | null>(null);

  private readonly eixo =
    viewChild.required<ElementRef<HTMLOListElement>>('eixo');
  private readonly larguraDoEixo = signal(0);
  private readonly destruir = inject(DestroyRef);

  protected readonly periodoCurto = periodoCurto;
  protected readonly rotuloTipoAusencia = rotuloTipoAusencia;
  protected readonly emOrdem = computed(() =>
    [...this.linhas()].sort((a, b) =>
      a.barras[0].inicio.localeCompare(b.barras[0].inicio),
    ),
  );

  constructor() {
    afterNextRender({
      read: () => {
        const eixo = this.eixo().nativeElement;
        const medir = () => this.larguraDoEixo.set(eixo.clientWidth);
        medir();
        if (typeof ResizeObserver === 'undefined') return;
        const observador = new ResizeObserver(medir);
        observador.observe(eixo);
        this.destruir.onDestroy(() => observador.disconnect());
      },
    });
  }

  protected rotuloCabeNaBarra(barra: BarraGantt): boolean {
    const largura = this.larguraDoEixo();
    return (
      barra.rotuloDentro &&
      (!largura ||
        (barra.larguraPct / 100) * largura >= LARGURA_MINIMA_ROTULO_PX)
    );
  }

  protected rotuloAntesDaBarra(barra: BarraGantt): boolean {
    return barra.esquerdaPct + barra.larguraPct > 70;
  }

  protected rotuloBarra(barra: {
    tipo: string;
    inicio: string;
    fim: string;
    situacao: string;
  }): string {
    const situacao = barra.situacao === 'PEDIDA' ? 'pedida' : 'aprovada';
    return `${rotuloTipoAusencia(barra.tipo)}, ${formatarPeriodoIso(barra.inicio, barra.fim)}, ${situacao}`;
  }
}
