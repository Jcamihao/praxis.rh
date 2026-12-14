import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { SO_ADMINISTRADORES_VEEM_PGR } from '../../dominio/textos-dp';
import { DialogoPgr } from '../dialogo-pgr/dialogo-pgr';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { LinhaPessoaDp } from '../linha-pessoa-dp/linha-pessoa-dp';
import { PilulaGrau } from '../pilula-grau/pilula-grau';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { TelaDpPgrService } from './tela-dp-pgr.service';

/** DP5 PGR: programas de gerenciamento de riscos por empresa e cargo. Só administradores. */
@Component({
  selector: 'prax-tela-dp-pgr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CabecalhoFolha,
    DialogoPgr,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaGrau,
    RotuloSaude,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpPgrService],
  templateUrl: './tela-dp-pgr.html',
  styleUrl: './tela-dp-pgr.scss',
})
export class TelaDpPgr {
  protected readonly servico = inject(TelaDpPgrService);
  protected readonly textoNegado = SO_ADMINISTRADORES_VEEM_PGR;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
