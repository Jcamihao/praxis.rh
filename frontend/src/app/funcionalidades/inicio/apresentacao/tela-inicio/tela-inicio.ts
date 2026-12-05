import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { contar } from '../../../../compartilhado/contar';
import { formatarPeriodoIso } from '../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../compartilhado/rotulo-tipo-ausencia';
import { montarLinhaDoTempo } from '../../dominio/linha-do-tempo';
import { TelaInicioService } from './tela-inicio.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Início (design "Início"): frases do dia, chegadas, pedidos e ponto pendente. */
@Component({
  selector: 'prax-tela-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Avatar, RouterLink],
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
  protected readonly linha = computed(() => {
    const chegadas = this.servico.dados()?.chegadas ?? [];
    return chegadas.length ? montarLinhaDoTempo(chegadas) : null;
  });
  protected readonly contar = contar;
  protected readonly formatarPeriodoIso = formatarPeriodoIso;
  protected readonly rotuloTipoAusencia = rotuloTipoAusencia;

  constructor() {
    void this.servico.atualizar();
  }
}
