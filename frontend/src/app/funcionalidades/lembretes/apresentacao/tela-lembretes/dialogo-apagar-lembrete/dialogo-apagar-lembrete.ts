import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../../compartilhado/icone/icone';

/**
 * Apagar é definitivo: uma confirmação antes do DELETE. Se a API recusar (403, lembrete de outra
 * pessoa), o mesmo diálogo vira o aviso do design, com a saída "marcar como concluído".
 */
@Component({
  selector: 'prax-dialogo-apagar-lembrete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal, Icone],
  templateUrl: './dialogo-apagar-lembrete.html',
  styleUrl: './dialogo-apagar-lembrete.scss',
})
export class DialogoApagarLembrete {
  readonly titulo = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly negado = input(false);
  /** 409 do DELETE: o lembrete veio de uma sugestão; o botão vira "Marcar como concluído". */
  readonly virarConcluir = input(false);
  readonly podeConcluir = input(true);
  readonly confirmar = output<void>();
  readonly concluir = output<void>();
  readonly fechar = output<void>();
}
