import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { ChipsEscolha } from '../chips-escolha/chips-escolha';
import { Icone } from '../icone/icone';

export type ValorDuracao = {
  sinal: '+' | '-';
  horas: string;
  minutos: string;
};

/**
 * Duração com sinal (DurationField do kit): Creditar ou Compensar, horas e minutos. Quem usa valida
 * o intervalo (de -12 h a +12 h). Com `comTipo` falso só as caixas aparecem; o conteúdo projetado
 * entra depois delas.
 */
@Component({
  selector: 'prax-campo-duracao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChipsEscolha, Icone],
  templateUrl: './campo-duracao.html',
  styleUrl: './campo-duracao.scss',
})
export class CampoDuracao {
  readonly sinal = input<'+' | '-'>('+');
  readonly horas = input('');
  readonly minutos = input('');
  readonly erro = input<string | null>(null);
  readonly comTipo = input(true);
  /** Dígitos aceitos nas horas (2 por padrão; o teto de HE vai a 744 h, com 3). Minutos seguem com 2. */
  readonly maxHoras = input(2);
  readonly mudou = output<ValorDuracao>();

  protected readonly tipos = [
    { valor: '+', rotulo: 'Creditar' },
    { valor: '-', rotulo: 'Compensar' },
  ];

  protected alterar(parte: Partial<ValorDuracao>): void {
    this.mudou.emit({
      sinal: this.sinal(),
      horas: this.horas(),
      minutos: this.minutos(),
      ...parte,
    });
  }

  protected digitar(evento: Event, campo: 'horas' | 'minutos'): void {
    const caixa = evento.target as HTMLInputElement;
    const limite = campo === 'horas' ? this.maxHoras() : 2;
    const limpo = caixa.value.replace(/\D/g, '').slice(0, limite);
    caixa.value = limpo;
    this.alterar({ [campo]: limpo });
  }
}
