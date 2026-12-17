import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../icone/icone';

/** Um indicador extra do cartão: rótulo e valor já formatado ("—" quando não há dado). */
export type IndicadorCusto = { rotulo: string; valor: string };

/** Cartão preto de custo: competência, "N de M empresas", número grande, indicadores extras e faixa amarela no estado parcial. Sem regra de negócio. */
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
  /** Indicadores extras, ao lado do valor principal. */
  readonly indicadores = input<IndicadorCusto[]>([]);
  /** Nota quando nenhum indicador tem dado; vazia não mostra nada. */
  readonly notaSemDados = input('');
  readonly parcial = input(false);
  readonly avisoParcial = input('');
}
