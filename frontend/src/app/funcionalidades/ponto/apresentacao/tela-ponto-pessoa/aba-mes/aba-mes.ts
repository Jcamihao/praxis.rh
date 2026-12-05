import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { DiaPonto } from '../../../../../compartilhado/dia-ponto/dia-ponto';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { nomeMes, type LinhaMes } from '../../../dominio/mes-ponto';
import { rotuloMes } from '../../../dominio/ponto';

/** Aba Mês: um dia por linha com as quatro batidas, as horas e a situação (PunchDayRow do design). */
@Component({
  selector: 'prax-aba-mes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DiaPonto, Icone, SecaoEditorial],
  templateUrl: './aba-mes.html',
  styleUrl: './aba-mes.scss',
})
export class AbaMes {
  readonly mes = input.required<string>();
  readonly linhas = input.required<LinhaMes[]>();
  readonly total = input.required<string>();
  readonly saldo = input.required<string>();
  readonly mudarMes = output<number>();
  readonly ajustar = output<string>();

  protected titulo(): string {
    const nome = nomeMes(this.mes());
    return nome.charAt(0).toUpperCase() + nome.slice(1);
  }

  protected rotulo(): string {
    return rotuloMes(this.mes());
  }
}
