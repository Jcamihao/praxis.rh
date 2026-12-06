import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { rotuloTipo } from '../../../../../compartilhado/rotulos-documento';
import type { ItemModelo } from '../../../dominio/modelo-documentos';

/** Linhas do modelo: editável (chave de obrigatório e remover) ou só leitura (ponto e texto). */
@Component({
  selector: 'prax-itens-modelo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './itens-modelo.html',
  styleUrl: './itens-modelo.scss',
})
export class ItensModelo {
  readonly itens = input.required<ItemModelo[]>();
  readonly editavel = input(false);
  readonly alternar = output<number>();
  readonly remover = output<number>();

  protected readonly rotuloTipo = rotuloTipo;

  protected numero(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }
}
