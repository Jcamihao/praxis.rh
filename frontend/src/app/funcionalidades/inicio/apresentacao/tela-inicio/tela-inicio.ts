import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { contar } from '../../../../compartilhado/contar';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import { TelaInicioService } from './tela-inicio.service';

/** Início (design "Início"): frases do dia, chegadas, pedidos e ponto pendente. */
@Component({
  selector: 'prax-tela-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  providers: [TelaInicioService],
  templateUrl: './tela-inicio.html',
  styleUrl: './tela-inicio.scss',
})
export class TelaInicio {
  protected readonly servico = inject(TelaInicioService);
  private readonly sessao = inject(SessaoStore);

  protected readonly primeiroNome = computed(
    () => (this.sessao.perfil()?.nome ?? '').split(' ')[0],
  );
  protected readonly contar = contar;
  protected readonly formatarDataIso = formatarDataIso;

  constructor() {
    void this.servico.atualizar();
  }
}
