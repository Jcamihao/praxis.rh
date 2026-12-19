import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';

/** Confirmação de reativação: o convite novo e a senha antiga caída precisam estar claros antes do clique. */
@Component({
  selector: 'prax-dialogo-reativar-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-reativar-usuario.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoReativarUsuario {
  readonly nome = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
}
