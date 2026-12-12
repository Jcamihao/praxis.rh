import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { Icone } from '../../../../../compartilhado/icone/icone';
import {
  MOTIVO_MAXIMO,
  MOTIVO_MINIMO,
} from '../../../aplicacao/folha.use-cases';

/** Modal "Reabrir competência" (F2): motivo de 10 a 500 caracteres, registrado na auditoria. */
@Component({
  selector: 'prax-dialogo-reabrir',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal, Icone],
  templateUrl: './dialogo-reabrir.html',
  styleUrl: './dialogo-reabrir.scss',
})
export class DialogoReabrir {
  readonly erro = input<string | null>(null);
  readonly reabrindo = input(false);
  readonly reabrir = output<string>();
  readonly fechar = output<void>();

  protected readonly maximo = MOTIVO_MAXIMO;
  protected readonly motivo = signal('');
  protected readonly invalido = computed(
    () => this.motivo().trim().length < MOTIVO_MINIMO,
  );

  protected digitar(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }
}
