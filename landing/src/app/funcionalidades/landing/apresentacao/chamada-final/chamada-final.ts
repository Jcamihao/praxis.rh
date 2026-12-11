import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { LINK_DEMONSTRACAO } from '../../dominio/contato';

@Component({
  selector: 'section[prax-chamada-final]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './chamada-final.html',
  styleUrl: './chamada-final.scss',
  host: { class: 'cta inverse', 'aria-labelledby': 't-cta' },
})
export class ChamadaFinal {
  protected readonly linkDemonstracao = LINK_DEMONSTRACAO;
}
