import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

@Component({
  selector: 'header[prax-cabecalho-contratar]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './cabecalho-contratar.html',
  styleUrl: './cabecalho-contratar.scss',
  host: { class: 'nav inverse', id: 'topo-nav' },
})
export class CabecalhoContratar {}
