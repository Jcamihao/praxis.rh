import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Avatar } from '../../../../../compartilhado/avatar/avatar';
import { formatarPeriodoIso } from '../../../../../compartilhado/data-iso';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import { TelaInicioService } from '../tela-inicio.service';

/** Início, seção Ponto (no celular, Pendências): registros que ficaram faltando, com Lembrar. */
@Component({
  selector: 'prax-secao-pendencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar, RouterLink, SecaoPainel],
  templateUrl: './secao-pendencias.html',
  styleUrl: './secao-pendencias.scss',
})
export class SecaoPendencias {
  protected readonly servico = inject(TelaInicioService);
  protected readonly viewport = inject(Viewport);
  readonly numero = input.required<string>();

  protected readonly formatarPeriodoIso = formatarPeriodoIso;
}
