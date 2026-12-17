import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../icone/icone';
import { PilulaDp } from '../pilula-status/pilula-status';

/** Selo "Regra em validação": pílula curta com balança (prazos dos conectores) ou nota longa (cálculos da Folha). */
@Component({
  selector: 'prax-selo-regra-validacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, PilulaDp],
  templateUrl: './selo-regra-validacao.html',
  styleUrl: './selo-regra-validacao.scss',
})
export class SeloRegraValidacao {
  readonly longo = input(false);
}
