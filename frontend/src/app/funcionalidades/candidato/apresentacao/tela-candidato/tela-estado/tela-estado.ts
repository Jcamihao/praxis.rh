import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  Icone,
  type NomeIcone,
} from '../../../../../compartilhado/icone/icone';

/** Tela de estado do candidato (link inválido, fechada, confirmação): ícone em círculo, frase grande e texto. */
@Component({
  selector: 'prax-tela-estado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './tela-estado.html',
  styleUrl: './tela-estado.scss',
})
export class TelaEstado {
  readonly titulo = input.required<string>();
  readonly texto = input<string | null>(null);
  readonly principal = input(false);
  readonly icone = input<NomeIcone | null>(null);
  /** Cor do círculo: claro (branco), preto ou azul (com ícone preto). */
  readonly tom = input<'claro' | 'preto' | 'azul'>('claro');
  /** Tamanho da frase em px: 34 (padrão), 32 (erro de rede) ou 36 (confirmação), como na referência. */
  readonly tamanhoTitulo = input<32 | 34 | 36>(34);
}
