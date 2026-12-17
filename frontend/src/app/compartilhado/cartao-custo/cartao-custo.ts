import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../icone/icone';

/** Cartão preto de custo: competência, "N de M empresas", número grande e faixa amarela no estado parcial. Sem regra de negócio. */
@Component({
  selector: 'prax-cartao-custo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './cartao-custo.html',
  styleUrl: './cartao-custo.scss',
})
export class CartaoCusto {
  readonly competencia = input.required<string>();
  readonly empresasNaCompetencia = input.required<number>();
  readonly empresasTotal = input.required<number>();
  /** Valor já formatado, ex.: "R$ 4.812,37". */
  readonly valor = input.required<string>();
  readonly rotuloValor = input('Horas extras do mês');
  readonly parcial = input(false);
  readonly avisoParcial = input('');
}
