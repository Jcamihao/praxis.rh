import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Avatar } from '../../../../compartilhado/avatar/avatar';

export type ColunaLinhaDp = { rotulo: string; valor: string; detalhe?: string };

/** Linha de lista do DP: avatar, nome e cargo, colunas de texto, pílulas e ações (projetadas). */
@Component({
  selector: 'prax-linha-pessoa-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar],
  templateUrl: './linha-pessoa-dp.html',
  styleUrl: './linha-pessoa-dp.scss',
})
export class LinhaPessoaDp {
  readonly nome = input.required<string>();
  readonly subtitulo = input('');
  /** Linhas que não são de uma pessoa (prazo, CAT) escondem o avatar. */
  readonly comAvatar = input(true);
  readonly colunas = input<ColunaLinhaDp[]>([]);
}
