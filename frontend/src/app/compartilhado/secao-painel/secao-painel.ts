import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { Viewport } from '../viewport';

/**
 * Seção do painel (Início e Pessoas). Desktop: título à esquerda (220 px) e conteúdo à direita.
 * Celular: número e título na mesma linha, com um texto à direita (slot [celular]).
 * Quem usa ajusta o espaço com as variáveis --secao-baixo e --secao-folga (desktop) e
 * --secao-baixo-celular e --secao-titulo-baixo (celular).
 */
@Component({
  selector: 'prax-secao-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './secao-painel.html',
  styleUrl: './secao-painel.scss',
})
export class SecaoPainel {
  protected readonly viewport = inject(Viewport);
  /** Não se chama `id`: o atributo estático ficaria também no elemento hospedeiro e duplicaria o id. */
  readonly idTitulo = input.required<string>();
  readonly numero = input.required<string>();
  readonly titulo = input.required<string>();
  /** Texto sob o título no desktop; o celular não mostra (o lado direito usa o slot [celular]). */
  readonly resumo = input('');
  readonly comLinha = input(true);
}
