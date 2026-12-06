import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

/** Toast do kit: pílula preta com ponto azul e, se couber, Desfazer. */
@Component({
  selector: 'prax-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
})
export class Toast {
  readonly texto = input.required<string>();
  readonly comDesfazer = input(false);
  readonly desfazer = output<void>();
}
