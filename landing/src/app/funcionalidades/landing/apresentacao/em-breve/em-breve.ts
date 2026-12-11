import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

@Component({
  selector: 'section[prax-em-breve]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './em-breve.html',
  styleUrl: './em-breve.scss',
  host: { class: 'section', id: 'em-breve', 'aria-labelledby': 't-breve' },
})
export class EmBreve {
  protected readonly modulosEmBreve: readonly string[] = [
    'Folha de pagamento',
    'DP',
  ];
}
