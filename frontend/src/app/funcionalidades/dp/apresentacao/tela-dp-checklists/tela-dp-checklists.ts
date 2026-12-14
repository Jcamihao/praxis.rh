import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { BlocoChecklist } from '../bloco-checklist/bloco-checklist';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { FluxoChecklists } from '../fluxo-checklists';
import { focarTituloAoEntrar } from '../foco-titulo';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { TelaDpChecklistsService } from './tela-dp-checklists.service';

/** DP6 Checklists: passos depois da admissão, com prazo e responsável. */
@Component({
  selector: 'prax-tela-dp-checklists',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Avatar,
    AvisoErro,
    BlocoChecklist,
    CabecalhoFolha,
    EstadoTelaDp,
    Icone,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [FluxoChecklists, TelaDpChecklistsService],
  templateUrl: './tela-dp-checklists.html',
  styleUrl: './tela-dp-checklists.scss',
})
export class TelaDpChecklists {
  protected readonly servico = inject(TelaDpChecklistsService);

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
