import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';

/** Aviso antes da primeira exportação (TELAS-R2 §2): dado pessoal em texto claro. */
@Component({
  selector: 'prax-dialogo-exportacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-exportacao.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoExportacao {
  readonly nomeArquivo = input.required<string>();
  readonly ocupado = input(false);
  readonly esperaSegundos = input(0);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
}
