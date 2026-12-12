import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Três pontos que trocam de cor em sequência, só com CSS: não usa relógio, então não prende o teste nem a tela. */
@Component({
  selector: 'prax-pontos-carregando',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pontos-carregando.html',
  styleUrl: './pontos-carregando.scss',
})
export class PontosCarregando {}
