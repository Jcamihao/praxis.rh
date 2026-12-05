import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

/** Toast do kit: pílula preta com ponto azul e, se couber, Desfazer. */
@Component({
  selector: 'prax-toast-lembretes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toast-lembretes.html',
  styleUrl: './toast-lembretes.scss',
})
export class ToastLembretes {
  readonly texto = input.required<string>();
  readonly comDesfazer = input(false);
  readonly desfazer = output<void>();
}
