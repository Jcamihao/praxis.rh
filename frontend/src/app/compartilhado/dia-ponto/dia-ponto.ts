import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

export type TipoDiaPonto = 'ok' | 'feriado' | 'ausencia' | 'pendente' | 'folga';

/**
 * Dia do mês no Ponto (PunchDayRow do kit): dia, quatro batidas, horas, situação e "Ajustar" na
 * pendência. No desktop é uma grade de sete colunas; no celular as batidas viram uma linha só.
 */
@Component({
  selector: 'prax-dia-ponto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dia-ponto.html',
  styleUrl: './dia-ponto.scss',
})
export class DiaPonto {
  /** Dia do mês com dois dígitos: "04". */
  readonly dia = input.required<string>();
  readonly semana = input.required<string>();
  /** Entrada, saída p/ intervalo, retorno e saída; null quando não há batida. */
  readonly batidas = input<readonly string[] | null>(null);
  readonly horas = input('—');
  readonly tipo = input<TipoDiaPonto>('ok');
  readonly rotulo = input('');
  readonly ajustar = output<void>();

  protected readonly vazias = ['—', '—', '—', '—'];
}
