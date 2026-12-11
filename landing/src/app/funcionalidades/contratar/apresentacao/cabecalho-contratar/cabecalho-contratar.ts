import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { URL_APP } from '../../../landing/dominio/contato';

@Component({
  selector: 'header[prax-cabecalho-contratar]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './cabecalho-contratar.html',
  styleUrl: './cabecalho-contratar.scss',
  host: { class: 'nav inverse', id: 'topo-nav' },
})
export class CabecalhoContratar {
  protected readonly urlApp = URL_APP;
}
