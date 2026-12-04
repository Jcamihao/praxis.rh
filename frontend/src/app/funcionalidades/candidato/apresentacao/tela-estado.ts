import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Tela de estado do candidato (link inválido, fechada, confirmação): só mostra o texto. */
@Component({
  selector: 'prax-tela-estado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-estado.html',
  styleUrl: './tela-estado.scss',
})
export class TelaEstado {
  readonly titulo = input.required<string>();
  readonly texto = input<string | null>(null);
  readonly principal = input(false);
}
