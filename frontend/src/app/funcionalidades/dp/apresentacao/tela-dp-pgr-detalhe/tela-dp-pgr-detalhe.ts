import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { SO_ADMINISTRADORES_VEEM_PGR } from '../../dominio/textos-dp';
import { BlocoAssinatura } from '../bloco-assinatura/bloco-assinatura';
import { DialogoAssinar } from '../bloco-assinatura/dialogo-assinar/dialogo-assinar';
import { DialogoPgr } from '../dialogo-pgr/dialogo-pgr';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { PilulaGrau } from '../pilula-grau/pilula-grau';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { TelaDpPgrDetalheService } from './tela-dp-pgr-detalhe.service';

/** DP5 Detalhe do PGR: riscos, edição e assinatura. Só administradores. */
@Component({
  selector: 'prax-tela-dp-pgr-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BlocoAssinatura,
    CabecalhoFolha,
    DialogoAssinar,
    DialogoPgr,
    EstadoTelaDp,
    Icone,
    PilulaGrau,
    RotuloSaude,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpPgrDetalheService],
  templateUrl: './tela-dp-pgr-detalhe.html',
  styleUrl: './tela-dp-pgr-detalhe.scss',
})
export class TelaDpPgrDetalhe {
  protected readonly servico = inject(TelaDpPgrDetalheService);
  protected readonly fluxo = this.servico.fluxoAssinatura;
  protected readonly textoNegado = SO_ADMINISTRADORES_VEEM_PGR;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
