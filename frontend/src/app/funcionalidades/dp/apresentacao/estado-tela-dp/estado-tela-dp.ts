import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';

/** Estados de tela do DP: erro com "Tentar de novo", carregando com esqueleto, ou o conteúdo projetado. */
@Component({
  selector: 'prax-estado-tela-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, EsqueletoLista, Icone],
  templateUrl: './estado-tela-dp.html',
  styleUrl: './estado-tela-dp.scss',
})
export class EstadoTelaDp {
  readonly carregando = input(false);
  readonly erro = input<string | null>(null);
  readonly rotulo = input('Carregando');
  readonly tentar = output<void>();
}
