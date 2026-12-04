import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

/**
 * Casca de diálogo modal (TELAS-R1 e design Painel): fundo escuro, foco vai
 * para o primeiro botão ao abrir, Esc e o botão Fechar avisam quem usa.
 */
@Component({
  selector: 'prax-dialogo-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'fechar.emit()' },
  template: `
    <div class="fundo" aria-hidden="true" (click)="fechar.emit()"></div>
    <section
      class="janela"
      role="dialog"
      aria-modal="true"
      [attr.aria-labelledby]="idTitulo"
    >
      <header>
        <h2 [id]="idTitulo">{{ titulo() }}<span class="ponto">.</span></h2>
        <button
          type="button"
          class="fechar"
          aria-label="Fechar"
          (click)="fechar.emit()"
        >
          ×
        </button>
      </header>
      <ng-content />
    </section>
  `,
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
