import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
import { VazioDp } from '../vazio-dp/vazio-dp';
import { DialogoEnviarCat } from './dialogo-enviar-cat/dialogo-enviar-cat';
import { DialogoRegistrarCat } from './dialogo-registrar-cat/dialogo-registrar-cat';
import { TelaDpCatService } from './tela-dp-cat.service';

/** DP4 CAT: comunicações de acidente de trabalho e prazo de envio. */
@Component({
  selector: 'prax-tela-dp-cat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    ChipsEscolha,
    DialogoEnviarCat,
    DialogoRegistrarCat,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaDp,
    PilulaPrazo,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpCatService],
  templateUrl: './tela-dp-cat.html',
  styleUrl: './tela-dp-cat.scss',
})
export class TelaDpCat {
  protected readonly servico = inject(TelaDpCatService);

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
