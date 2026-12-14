import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChipsEscolha } from '../../../../compartilhado/chips-escolha/chips-escolha';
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
import { DialogoRegistrarAso } from './dialogo-registrar-aso/dialogo-registrar-aso';
import { TelaDpAsosService } from './tela-dp-asos.service';

/** DP3 ASO: lista de atestados com filtro por tipo e por janela de vencimento. */
@Component({
  selector: 'prax-tela-dp-asos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    ChipsEscolha,
    DialogoRegistrarAso,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaDp,
    PilulaPrazo,
    RotuloSaude,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpAsosService],
  templateUrl: './tela-dp-asos.html',
  styleUrl: './tela-dp-asos.scss',
})
export class TelaDpAsos {
  protected readonly servico = inject(TelaDpAsosService);

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
