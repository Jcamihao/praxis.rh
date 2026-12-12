import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Destino de quem cai numa área que o escritório não contratou (403). */
@Component({
  selector: 'prax-tela-sem-acesso',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-sem-acesso.html',
  styleUrl: './tela-sem-acesso.scss',
})
export class TelaSemAcesso {}
