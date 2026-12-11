import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';

export type EstatisticaFolha = {
  valor: string;
  rotulo: string;
  destaque?: boolean;
};

/** Faixa preta do topo das telas da Folha (título, subtítulo, voltar e números). */
@Component({
  selector: 'prax-cabecalho-folha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RouterLink],
  templateUrl: './cabecalho-folha.html',
  styleUrl: './cabecalho-folha.scss',
})
export class CabecalhoFolha {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  readonly voltarTexto = input<string | null>(null);
  readonly voltarLink = input<unknown[] | null>(null);
  readonly voltarQuery = input<Record<string, string> | null>(null);
  readonly estatisticas = input<EstatisticaFolha[]>([]);
}
