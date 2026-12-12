import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { Icone } from '../../../../../compartilhado/icone/icone';
import type { FormatoExportacao } from '../../../dominio/exportacao';

/** Modal "Exportar" (F10): JSON completo ou CSV resumo da competência fechada. Avisa a guarda antes do download. */
@Component({
  selector: 'prax-dialogo-exportar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal, Icone],
  templateUrl: './dialogo-exportar.html',
  styleUrl: './dialogo-exportar.scss',
})
export class DialogoExportar {
  readonly competencia = input.required<string>();
  readonly erro = input<string | null>(null);
  readonly ocupado = input(false);
  readonly exportar = output<FormatoExportacao>();
  readonly fechar = output<void>();
}
