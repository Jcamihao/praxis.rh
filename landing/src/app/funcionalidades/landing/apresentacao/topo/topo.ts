import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { PalcoTela } from '../../../../compartilhado/apresentacao/palco-tela/palco-tela';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import type { TelaApp } from '../../dominio/tela-app';

@Component({
  selector: 'section[prax-topo]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [PalcoTela],
  templateUrl: './topo.html',
  styleUrl: './topo.scss',
  host: { class: 'hero inverse', 'aria-labelledby': 'titulo' },
})
export class Topo {
  protected readonly linkDemonstracao = inject(LINKS_FORMULARIOS).demonstracao;
  protected readonly tela: TelaApp = {
    slug: 'inicio',
    altDesktop:
      'Tela Início do Praxis RH no computador: resumo do dia com 10 de 12 pessoas na empresa, 3 atrasos, 1 ausente e 2 pedidos, seguido da linha de chegadas.',
    altCelular:
      'Tela Início do Praxis RH no celular: resumo do dia e pedidos de ausência para aceitar ou recusar.',
  };
}
