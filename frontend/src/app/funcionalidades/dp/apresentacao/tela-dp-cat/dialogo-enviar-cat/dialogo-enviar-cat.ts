import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import type { AvisoModalDp } from '../../aviso-modal-dp';

/** Modal "Marcar como enviada": só registra que a pessoa já enviou a CAT. Quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-enviar-cat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-enviar-cat.html',
  styleUrl: './dialogo-enviar-cat.scss',
})
export class DialogoEnviarCat {
  readonly nome = input.required<string>();
  readonly dataDoRegistro = input.required<string>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();

  protected readonly podeConfirmar = computed(
    () => !this.salvando() && !this.aviso()?.desconhecido,
  );
}
