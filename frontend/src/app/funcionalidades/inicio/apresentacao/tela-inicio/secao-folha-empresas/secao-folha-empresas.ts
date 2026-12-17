import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../../compartilhado/pilula-status/pilula-status';
import { PilulaPrazoFolha } from '../../../../../compartilhado/pilula-prazo-folha/pilula-prazo-folha';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import { montarLinhasFolha } from '../../../dominio/folha-inicio';
import type { FolhaInicio } from '../../../dominio/inicio';

/** Início, seção 04: folha da competência do mês anterior, uma linha por empresa. */
@Component({
  selector: 'prax-secao-folha-empresas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, PilulaDp, PilulaPrazoFolha, RouterLink, SecaoPainel],
  templateUrl: './secao-folha-empresas.html',
  styleUrl: './secao-folha-empresas.scss',
})
export class SecaoFolhaEmpresas {
  protected readonly viewport = inject(Viewport);
  readonly folha = input.required<FolhaInicio>();
  readonly numero = input.required<string>();

  protected readonly linhas = computed(() =>
    montarLinhasFolha(this.folha().empresas),
  );
}
