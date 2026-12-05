import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icone } from '../icone/icone';

/** Linha discreta com cadeado sob um campo que pode ter dado de saúde (SensitiveHint do kit). */
@Component({
  selector: 'prax-dica-sensivel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './dica-sensivel.html',
  styleUrl: './dica-sensivel.scss',
})
export class DicaSensivel {}
