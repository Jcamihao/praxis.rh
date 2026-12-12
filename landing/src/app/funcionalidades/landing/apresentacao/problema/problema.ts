import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

@Component({
  selector: 'section[prax-problema]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './problema.html',
  styleUrl: './problema.scss',
  host: { class: 'section', id: 'problema', 'aria-labelledby': 't-problema' },
})
export class Problema {}
