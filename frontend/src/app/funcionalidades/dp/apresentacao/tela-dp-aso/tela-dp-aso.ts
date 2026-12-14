import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { AvisoPrazos } from '../aviso-prazos/aviso-prazos';
import { BlocoAssinatura } from '../bloco-assinatura/bloco-assinatura';
import { DialogoAssinar } from '../bloco-assinatura/dialogo-assinar/dialogo-assinar';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { PilulaDp } from '../pilula-dp/pilula-dp';
import { PilulaPrazo } from '../pilula-prazo/pilula-prazo';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { DialogoRegistrarAso } from '../tela-dp-asos/dialogo-registrar-aso/dialogo-registrar-aso';
import { DialogoAnexarAso } from './dialogo-anexar-aso/dialogo-anexar-aso';
import { TelaDpAsoService } from './tela-dp-aso.service';

/** DP3 Detalhe do ASO: resultado, anexo e assinatura. */
@Component({
  selector: 'prax-tela-dp-aso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    BlocoAssinatura,
    CabecalhoFolha,
    DialogoAnexarAso,
    DialogoAssinar,
    DialogoRegistrarAso,
    EstadoTelaDp,
    Icone,
    PilulaDp,
    PilulaPrazo,
    RotuloSaude,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpAsoService],
  templateUrl: './tela-dp-aso.html',
  styleUrl: './tela-dp-aso.scss',
})
export class TelaDpAso {
  protected readonly servico = inject(TelaDpAsoService);
  protected readonly fluxo = this.servico.fluxoAssinatura;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
