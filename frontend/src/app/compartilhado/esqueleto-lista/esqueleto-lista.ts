import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Carregando: barra de título e cartão com cinco linhas (Skeleton do kit). `rotulo` é o aviso para leitor de tela. */
@Component({
  selector: 'prax-esqueleto-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './esqueleto-lista.html',
  styleUrl: './esqueleto-lista.scss',
})
export class EsqueletoLista {
  readonly rotulo = input.required<string>();
  protected readonly larguras = ['62%', '48%', '70%', '40%', '55%'];
}
