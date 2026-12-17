import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Toast } from '../../../../compartilhado/toast/toast';
import { Viewport } from '../../../../compartilhado/viewport';
import { SecaoChegadas } from './secao-chegadas/secao-chegadas';
import { SecaoCusto } from './secao-custo/secao-custo';
import { SecaoFolhaEmpresas } from './secao-folha-empresas/secao-folha-empresas';
import { SecaoObrigacoes } from './secao-obrigacoes/secao-obrigacoes';
import { SecaoPedidos } from './secao-pedidos/secao-pedidos';
import { SecaoPendencias } from './secao-pendencias/secao-pendencias';
import { TelaInicioService } from './tela-inicio.service';

/** Início (design "Início"): frases do dia, chegadas, pedidos, ponto pendente e os conectores 04 a 06. */
@Component({
  selector: 'prax-tela-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    RouterLink,
    SecaoChegadas,
    SecaoCusto,
    SecaoFolhaEmpresas,
    SecaoObrigacoes,
    SecaoPedidos,
    SecaoPendencias,
    Toast,
  ],
  providers: [TelaInicioService],
  templateUrl: './tela-inicio.html',
  styleUrl: './tela-inicio.scss',
})
export class TelaInicio {
  protected readonly servico = inject(TelaInicioService);
  protected readonly viewport = inject(Viewport);
  private readonly sessao = inject(SessaoStore);

  protected readonly primeiroNome = computed(
    () => (this.sessao.perfil()?.nome ?? '').split(' ')[0],
  );

  /** O protótipo fecha a data com ponto no desktop e sem ponto no celular. */
  protected readonly dataDoDia = computed(() => {
    const data = this.servico.dataExtenso();
    return this.viewport.celular() ? data.replace(/\.$/, '') : data;
  });

  constructor() {
    void this.servico.atualizar();
  }
}
