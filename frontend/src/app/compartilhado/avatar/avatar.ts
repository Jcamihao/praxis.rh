import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { indiceCorAvatar } from '../cor-avatar';
import { iniciais } from '../iniciais';

/** Avatar de iniciais com pastel tirado do nome (brandbook v3), sempre com texto preto. */
@Component({
  selector: 'prax-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './avatar.html',
  styleUrl: './avatar.scss',
  host: {
    '[class]': "'cor-' + cor()",
    'aria-hidden': 'true',
  },
})
export class Avatar {
  readonly nome = input.required<string>();
  protected readonly texto = computed(() => iniciais(this.nome()));
  protected readonly cor = computed(() => indiceCorAvatar(this.nome()));
}
