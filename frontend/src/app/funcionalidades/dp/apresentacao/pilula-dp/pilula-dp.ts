import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type TomPilulaDp =
  'amarelo' | 'rosa' | 'azul' | 'periwinkle' | 'cinza' | 'branco';
export type FormaPilulaDp = 'cheio' | 'anel' | 'quadrado' | 'vazado' | 'traco';

/** Pílula de status do DP: rótulo sempre escrito; a forma do ponto reforça o sentido (nunca só cor). */
@Component({
  selector: 'prax-pilula-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pilula-dp.html',
  styleUrl: './pilula-dp.scss',
  host: { '[class]': "'tom-' + tom() + ' forma-' + forma()" },
})
export class PilulaDp {
  readonly rotulo = input.required<string>();
  readonly tom = input<TomPilulaDp>('cinza');
  readonly forma = input<FormaPilulaDp>('cheio');
}
