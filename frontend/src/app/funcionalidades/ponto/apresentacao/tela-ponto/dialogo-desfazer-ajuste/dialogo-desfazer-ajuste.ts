import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { formatarDataIso } from '../../../../../compartilhado/data-iso';

/** Confirmação do Desfazer: o DELETE apaga todas as batidas do dia, não só o ajuste. */
@Component({
  selector: 'prax-dialogo-desfazer-ajuste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-desfazer-ajuste.html',
  styleUrl: './dialogo-desfazer-ajuste.scss',
})
export class DialogoDesfazerAjuste {
  readonly nomePessoa = input.required<string>();
  readonly dia = input.required<string>();
  readonly ocupado = input(false);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();

  protected formatarData(): string {
    return formatarDataIso(this.dia());
  }
}
