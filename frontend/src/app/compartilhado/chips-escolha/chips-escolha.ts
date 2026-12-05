import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

export type OpcaoChip = { valor: string; rotulo: string };

/** Grupo de pílulas de escolha única, 44 px (ChoiceChips do kit). A marcada fica preta. */
@Component({
  selector: 'prax-chips-escolha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chips-escolha.html',
  styleUrl: './chips-escolha.scss',
  host: { '[class.junto]': "tom() === 'junto'" },
})
export class ChipsEscolha {
  readonly opcoes = input.required<OpcaoChip[]>();
  readonly valor = input<string | null>(null);
  readonly rotulo = input.required<string>();
  readonly tom = input<'separado' | 'junto'>('separado');
  readonly mudou = output<string>();
}
