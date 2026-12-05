import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../../../../../../compartilhado/icone/icone';
import type { AnaliseFerias } from '../../../../dominio/ausencias';

/** Saldo de férias da pessoa e as quatro regras objetivas, dentro do diálogo Novo pedido. */
@Component({
  selector: 'prax-painel-ferias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './painel-ferias.html',
  styleUrl: './painel-ferias.scss',
})
export class PainelFerias {
  readonly analise = input<AnaliseFerias | null>(null);
  readonly carregando = input(false);
}
