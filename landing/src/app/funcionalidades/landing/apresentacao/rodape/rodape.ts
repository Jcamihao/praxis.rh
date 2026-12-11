import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { EMAIL_CONTATO } from '../../dominio/contato';

@Component({
  selector: 'footer[prax-rodape]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './rodape.html',
  styleUrl: './rodape.scss',
  host: { class: 'footer inverse' },
})
export class Rodape {
  protected readonly emailContato = EMAIL_CONTATO;
  protected readonly linkEmail = `mailto:${EMAIL_CONTATO}`;
  protected readonly ano = new Date().getFullYear();
}
