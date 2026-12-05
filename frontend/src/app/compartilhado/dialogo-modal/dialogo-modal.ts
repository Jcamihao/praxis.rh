import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Icone } from '../icone/icone';

/**
 * Casca de diálogo modal (TELAS-R1 e design Painel): fundo escuro, foco vai
 * para o primeiro botão ao abrir, Esc e o botão Fechar avisam quem usa.
 */
@Component({
  selector: 'prax-dialogo-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '(document:keydown.escape)': 'fechar.emit()' },
  templateUrl: './dialogo-modal.html',
  styleUrl: './dialogo-modal.scss',
})
export class DialogoModal {
  readonly titulo = input.required<string>();
  readonly fechar = output<void>();
  protected readonly idTitulo = 'titulo-dialogo';

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>('button')?.focus(),
    );
  }
}
