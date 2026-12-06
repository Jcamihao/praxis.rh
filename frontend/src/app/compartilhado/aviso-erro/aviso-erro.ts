import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../icone/icone';

/** Aviso de erro do brandbook v3: rosa pastel, texto preto, borda de 2px, ícone e mensagem em negrito. Sem vermelho. */
@Component({
  selector: 'prax-aviso-erro',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './aviso-erro.html',
  styleUrl: './aviso-erro.scss',
  host: { role: 'alert' },
})
export class AvisoErro {
  readonly texto = input.required<string>();
}
