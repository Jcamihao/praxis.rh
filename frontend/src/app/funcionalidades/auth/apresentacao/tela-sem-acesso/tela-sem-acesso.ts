import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Destino de quem não tem módulo nenhum ligado no escritório. */
@Component({
  selector: 'prax-tela-sem-acesso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-sem-acesso.html',
  styleUrl: './tela-sem-acesso.scss',
})
export class TelaSemAcesso {}
