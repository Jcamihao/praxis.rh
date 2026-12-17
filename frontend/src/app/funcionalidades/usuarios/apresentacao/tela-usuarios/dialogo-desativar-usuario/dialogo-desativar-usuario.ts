import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';

/** Confirmação antes de desativar: uma etapa, texto claro de que a tela não reativa. */
@Component({
  selector: 'prax-dialogo-desativar-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-desativar-usuario.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoDesativarUsuario {
  readonly nome = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
}
