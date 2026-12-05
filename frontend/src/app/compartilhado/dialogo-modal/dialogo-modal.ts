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
  host: {
    '(document:keydown.escape)': 'fechar.emit()',
    '[style.--largura-janela]': 'largura()',
  },
  templateUrl: './dialogo-modal.html',
  styleUrl: './dialogo-modal.scss',
})
export class DialogoModal {
  readonly titulo = input.required<string>();
  readonly fechar = output<void>();
  /** Largura da janela no desktop (o Dialog do kit usa 540 px; Novo pedido usa 620 px). */
  readonly largura = input('min(600px, calc(100% - 32px))');
  protected readonly idTitulo = 'titulo-dialogo';

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>('button')?.focus(),
    );
  }
}
