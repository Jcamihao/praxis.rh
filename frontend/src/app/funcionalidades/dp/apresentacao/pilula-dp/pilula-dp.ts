import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone, type NomeIcone } from '../../../../compartilhado/icone/icone';

export type TomPilulaDp =
  'amarelo' | 'rosa' | 'azul' | 'periwinkle' | 'cinza' | 'branco';
export type FormaPilulaDp = 'cheio' | 'anel' | 'quadrado' | 'vazado' | 'traco';

/** Pílula de status do DP: rótulo sempre escrito; a forma do ponto (ou o ícone) reforça o sentido (nunca só cor). */
@Component({
  selector: 'prax-pilula-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './pilula-dp.html',
  styleUrl: './pilula-dp.scss',
  host: { '[class]': "'tom-' + tom() + ' forma-' + forma()" },
})
export class PilulaDp {
  readonly rotulo = input.required<string>();
  readonly tom = input<TomPilulaDp>('cinza');
  readonly forma = input<FormaPilulaDp>('cheio');
  /** Variante com ícone no lugar do ponto (selo de assinatura). */
  readonly icone = input<NomeIcone | null>(null);
}
