import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Seção editorial do kit (EditorialSection): número, título com ponto azul e resumo à esquerda (220 px); o conteúdo vai à direita. */
@Component({
  selector: 'prax-secao-editorial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './secao-editorial.html',
  styleUrl: './secao-editorial.scss',
})
export class SecaoEditorial {
  /** Não se chama `id`: o atributo estático ficaria também no elemento hospedeiro e duplicaria o id. */
  readonly idTitulo = input.required<string>();
  readonly numero = input.required<string>();
  readonly titulo = input.required<string>();
  readonly resumo = input('');
  /** Linha cinza embaixo, como nas seções que têm outra depois. */
  readonly comLinha = input(false);
}
