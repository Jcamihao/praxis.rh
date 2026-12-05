import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Carregando: barra de título e cartão com cinco linhas (Skeleton do kit). */
@Component({
  selector: 'prax-esqueleto-lembretes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './esqueleto-lembretes.html',
  styleUrl: './esqueleto-lembretes.scss',
})
export class EsqueletoLembretes {
  protected readonly larguras = ['62%', '48%', '70%', '40%', '55%'];
}
