import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { formatarPeriodoIso } from '../../../../compartilhado/data-iso';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { DialogoNovaColetiva } from './dialogo-nova-coletiva/dialogo-nova-coletiva';
import { TelaFeriasColetivasService } from './tela-ferias-coletivas.service';
import type { NovaColetiva } from '../../dominio/ferias-coletivas';

/** Lista de férias coletivas (F4): campanhas da empresa em um ano civil. */
@Component({
  selector: 'prax-tela-ferias-coletivas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoNovaColetiva, EsqueletoLista, Icone, PilulaDp],
  providers: [TelaFeriasColetivasService],
  templateUrl: './tela-ferias-coletivas.html',
  styleUrl: './tela-ferias-coletivas.scss',
})
export class TelaFeriasColetivas {
  protected readonly servico = inject(TelaFeriasColetivasService);
  protected readonly formatarPeriodoIso = formatarPeriodoIso;

  constructor() {
    void this.servico.iniciar();
  }

  protected escolherEmpresa(evento: Event): void {
    this.servico.escolherEmpresa((evento.target as HTMLSelectElement).value);
  }

  protected escolherAno(evento: Event): void {
    this.servico.escolherAno((evento.target as HTMLInputElement).value);
  }

  protected salvarNova(nova: NovaColetiva): void {
    void this.servico.criarColetiva(nova);
  }
}
