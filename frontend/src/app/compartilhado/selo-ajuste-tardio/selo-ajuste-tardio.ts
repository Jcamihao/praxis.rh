import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PilulaDp } from '../pilula-status/pilula-status';

/** Selo "Ajuste tardio": pílula amarela com ícone de histórico, na linha do dia do Ponto. */
@Component({
  selector: 'prax-selo-ajuste-tardio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PilulaDp],
  templateUrl: './selo-ajuste-tardio.html',
  styleUrl: './selo-ajuste-tardio.scss',
})
export class SeloAjusteTardio {}
