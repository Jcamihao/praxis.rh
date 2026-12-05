import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

/** Apagar é definitivo: uma confirmação antes do DELETE. */
@Component({
  selector: 'prax-dialogo-apagar-lembrete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-apagar-lembrete.html',
  styleUrl: './dialogo-apagar-lembrete.scss',
})
export class DialogoApagarLembrete {
  readonly titulo = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
}
