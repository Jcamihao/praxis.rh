import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Icone } from '../icone/icone';

/** Sete pílulas de segunda a domingo para ligar e desligar dias úteis (WeekdayPicker do kit). */
@Component({
  selector: 'prax-seletor-dias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './seletor-dias.html',
  styleUrl: './seletor-dias.scss',
})
export class SeletorDias {
  /** Sete valores, de segunda (0) a domingo (6). */
  readonly valor = input.required<boolean[]>();
  readonly erro = input<string | null>(null);
  readonly mudou = output<boolean[]>();

  protected readonly dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

  protected alternar(indice: number): void {
    this.mudou.emit(
      this.valor().map((ligado, i) => (i === indice ? !ligado : ligado)),
    );
  }
}
