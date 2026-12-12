import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { PERGUNTAS } from '../../dominio/perguntas';

@Component({
  selector: 'section[prax-perguntas]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './perguntas.html',
  styleUrl: './perguntas.scss',
  host: { class: 'section', id: 'perguntas', 'aria-labelledby': 't-faq' },
})
export class Perguntas {
  protected readonly perguntas = PERGUNTAS;
}
