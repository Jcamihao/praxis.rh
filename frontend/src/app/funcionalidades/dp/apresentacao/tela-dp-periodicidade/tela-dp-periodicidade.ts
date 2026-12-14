import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import {
  ALTERACAO_NAO_SE_APAGA,
  ALTERACAO_VALE_A_PARTIR_DA_DATA,
  SO_ADMINISTRADORES_ALTERAM,
} from '../../dominio/textos-dp';
import { AvisoPrazos } from '../aviso-prazos/aviso-prazos';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { LinhaPessoaDp } from '../linha-pessoa-dp/linha-pessoa-dp';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { DialogoNovaAlteracao } from './dialogo-nova-alteracao/dialogo-nova-alteracao';
import { TelaDpPeriodicidadeService } from './tela-dp-periodicidade.service';

/** DP8 Periodicidade: validade do ASO periódico, por regra e por empresa. */
@Component({
  selector: 'prax-tela-dp-periodicidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    DialogoNovaAlteracao,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpPeriodicidadeService],
  templateUrl: './tela-dp-periodicidade.html',
  styleUrl: './tela-dp-periodicidade.scss',
})
export class TelaDpPeriodicidade {
  protected readonly servico = inject(TelaDpPeriodicidadeService);
  protected readonly naoSeApaga = ALTERACAO_NAO_SE_APAGA;
  protected readonly valeAPartirDaData = ALTERACAO_VALE_A_PARTIR_DA_DATA;
  protected readonly motivoSoAdmin = SO_ADMINISTRADORES_ALTERAM;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
