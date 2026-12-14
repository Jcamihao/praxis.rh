import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { AvisoPrazos } from '../aviso-prazos/aviso-prazos';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { LinhaPessoaDp } from '../linha-pessoa-dp/linha-pessoa-dp';
import { PilulaDp } from '../pilula-dp/pilula-dp';
import { PilulaPrazo } from '../pilula-prazo/pilula-prazo';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { DialogoEncerrarAfastamento } from './dialogo-encerrar-afastamento/dialogo-encerrar-afastamento';
import { DialogoProrrogarAfastamento } from './dialogo-prorrogar-afastamento/dialogo-prorrogar-afastamento';
import { TelaDpAfastamentoService } from './tela-dp-afastamento.service';

/** DP2 Detalhe do afastamento: período, prorrogação, prazo e CAT ligadas. */
@Component({
  selector: 'prax-tela-dp-afastamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    DialogoEncerrarAfastamento,
    DialogoProrrogarAfastamento,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaDp,
    PilulaPrazo,
    RotuloSaude,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpAfastamentoService],
  templateUrl: './tela-dp-afastamento.html',
  styleUrl: './tela-dp-afastamento.scss',
})
export class TelaDpAfastamento {
  protected readonly servico = inject(TelaDpAfastamentoService);

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
