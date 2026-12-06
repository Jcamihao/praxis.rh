import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';

/** Cancelamento em duas etapas (TELAS-R1 1.4): texto, depois confirmação. */
@Component({
  selector: 'prax-dialogo-cancelamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-cancelamento.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoCancelamento {
  readonly pessoaNome = input.required<string>();
  readonly empresaNome = input.required<string>();
  readonly ocupado = input(false);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();

  protected readonly etapa = signal<1 | 2>(1);
}
