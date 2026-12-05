import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';

/** Confirmação de apagar um ajuste de banco (Dialog "Apagar ajuste" do design). */
@Component({
  selector: 'prax-dialogo-apagar-ajuste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-apagar-ajuste.html',
  styleUrl: './dialogo-apagar-ajuste.scss',
})
export class DialogoApagarAjuste {
  /** Resumo do ajuste: "+2h em 14/11: Plantão no fechamento do mês." */
  readonly resumo = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
}
