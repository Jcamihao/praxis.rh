import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ChipsEscolha,
  type OpcaoChip,
} from '../../../../compartilhado/chips-escolha/chips-escolha';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { AvisoPrazos } from '../aviso-prazos/aviso-prazos';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { LinhaPessoaDp } from '../linha-pessoa-dp/linha-pessoa-dp';
import { PilulaPrazo } from '../pilula-prazo/pilula-prazo';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { TelaDpPainelService } from './tela-dp-painel.service';

/** DP1 Painel de saúde: indicadores no topo e três seções (sem ASO, ASO vencendo, prazos). */
@Component({
  selector: 'prax-tela-dp-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    ChipsEscolha,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaPrazo,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpPainelService],
  templateUrl: './tela-dp-painel.html',
  styleUrl: './tela-dp-painel.scss',
})
export class TelaDpPainel {
  protected readonly servico = inject(TelaDpPainelService);
  protected readonly janelas: OpcaoChip[] = [
    { valor: '30', rotulo: '30 dias' },
    { valor: '15', rotulo: '15 dias' },
    { valor: '7', rotulo: '7 dias' },
  ];

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
