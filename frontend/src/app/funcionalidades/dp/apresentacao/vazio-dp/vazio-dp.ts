import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Cartão de lista vazia: frase curta e, se houver, a ação (botão projetado). */
@Component({
  selector: 'prax-vazio-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>{{ texto() }}</p><ng-content />',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      padding: 22px 24px;
      border-radius: var(--prax-raio-cartao);
      background: var(--prax-branco);
    }

    p {
      margin: 0;
      font-family: var(--prax-fonte-titulo);
      font-size: 20px;
      font-weight: 700;
      line-height: 1.25;
    }
  `,
})
export class VazioDp {
  readonly texto = input.required<string>();
}
