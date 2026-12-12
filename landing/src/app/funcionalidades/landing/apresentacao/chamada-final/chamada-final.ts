import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';

@Component({
  selector: 'section[prax-chamada-final]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './chamada-final.html',
  styleUrl: './chamada-final.scss',
  host: { class: 'cta inverse', 'aria-labelledby': 't-cta' },
})
export class ChamadaFinal {
  protected readonly linkDemonstracao = inject(LINKS_FORMULARIOS).demonstracao;
}
