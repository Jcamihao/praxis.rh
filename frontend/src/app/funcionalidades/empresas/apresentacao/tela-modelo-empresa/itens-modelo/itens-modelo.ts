import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { rotuloTipo } from '../../../../../compartilhado/rotulos-documento';
import type { ItemModelo } from '../../../dominio/modelo-documentos';

export type RenomeacaoItem = { indice: number; valor: string };

/** Linhas do modelo: editável (nome digitável, chave de obrigatório e remover) ou só leitura (ponto e texto). */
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
  readonly erros = input<(string | null)[]>([]);
  readonly alternar = output<number>();
  readonly remover = output<number>();
  readonly renomear = output<RenomeacaoItem>();

  protected readonly rotuloTipo = rotuloTipo;

  protected numero(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }
}
