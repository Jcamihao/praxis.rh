import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../icone/icone';
import { PilulaDp } from '../pilula-status/pilula-status';

export type VariantePrazoFolha = 'atrasada' | 'sem-competencia';

/** Pílula de prazo da Folha: "Atrasada" (contorno preto, relógio, texto livre) ou "Sem competência" (contorno com anel). */
@Component({
  selector: 'prax-pilula-prazo-folha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, PilulaDp],
  templateUrl: './pilula-prazo-folha.html',
  styleUrl: './pilula-prazo-folha.scss',
})
export class PilulaPrazoFolha {
  readonly variante = input<VariantePrazoFolha>('atrasada');
  /** Texto da variante atrasada, ex.: "Atrasada · prazo era 07/12". */
  readonly texto = input('Atrasada');
}
