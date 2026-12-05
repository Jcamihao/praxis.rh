import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { formatarPeriodoIso } from '../../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../../compartilhado/rotulo-tipo-ausencia';
import type { LinhaGantt, Marca } from '../../../dominio/ausencias';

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

  protected readonly formatarPeriodoIso = formatarPeriodoIso;

  /** Subtítulo do nome no calendário: tipo e situação da primeira barra (design: "Férias, pendente"). */
  protected subtituloLinha(linha: LinhaGantt): string {
    const barra = linha.barras[0];
    const situacao = barra.situacao === 'PEDIDA' ? 'pendente' : 'aprovada';
    return `${rotuloTipoAusencia(barra.tipo)}, ${situacao}`;
  }

  protected primeiroEixo(esquerdaPct: number): boolean {
    return esquerdaPct === 0;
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
