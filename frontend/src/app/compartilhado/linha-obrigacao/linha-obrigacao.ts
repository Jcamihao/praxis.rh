import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { isoParaBr } from '../data-br';

/** Linha de obrigação: rótulo, "Vence em dd/mm", coluna Vencimento e a nota de dia não útil. O selo entra por ng-content. */
@Component({
  selector: 'prax-linha-obrigacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './linha-obrigacao.html',
  styleUrl: './linha-obrigacao.scss',
})
export class LinhaObrigacao {
  readonly rotulo = input.required<string>();
  /** Vencimento ISO `AAAA-MM-DD`, já antecipado quando cai em dia não útil. */
  readonly vencimento = input.required<string>();
  /** Data original ISO quando o vencimento foi antecipado; null caso contrário. */
  readonly dataOriginal = input<string | null>(null);

  protected readonly vencimentoBr = computed(() =>
    isoParaBr(this.vencimento()),
  );
  protected readonly diaVencimento = computed(() =>
    this.vencimentoBr().slice(0, 5),
  );
  protected readonly diaOriginal = computed(() => {
    const original = this.dataOriginal();
    return original ? isoParaBr(original).slice(0, 5) : null;
  });
  protected readonly notaAntecipado = computed(() =>
    this.diaOriginal() ? ' · antecipado: dia não útil' : '',
  );
}
