import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import {
  formatarDataIso,
  formatarPeriodoIso,
} from '../../../../compartilhado/data-iso';
import { DialogoModal } from '../../../../compartilhado/dialogo-modal/dialogo-modal';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { contar } from '../../../../compartilhado/contar';
import {
  ROTULO_PENDENCIA,
  type DestinatarioAviso,
} from '../../dominio/ferias-coletivas';
import { TelaFeriasColetivasDetalheService } from './tela-ferias-coletivas-detalhe.service';

/** Detalhe da campanha: avisos, pré-visualização, aplicar e cancelar. */
@Component({
  selector: 'prax-tela-ferias-coletivas-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    DialogoModal,
    EsqueletoLista,
    Icone,
    PilulaDp,
    RouterLink,
  ],
  providers: [TelaFeriasColetivasDetalheService],
  templateUrl: './tela-ferias-coletivas-detalhe.html',
  styleUrl: './tela-ferias-coletivas-detalhe.scss',
})
export class TelaFeriasColetivasDetalhe {
  protected readonly servico = inject(TelaFeriasColetivasDetalheService);
  protected readonly formatarDataIso = formatarDataIso;
  protected readonly formatarPeriodoIso = formatarPeriodoIso;
  protected readonly contar = contar;
  /**
   * Cópia defensiva: field de classe que aponta direto para um const do domínio
   * chega `undefined` no bundle de testes do builder unit-test experimental
   * (mesmo defeito medido em `destinatarios`; ver revisao da F4).
   */
  protected readonly rotuloPendencia = { ...ROTULO_PENDENCIA };

  constructor() {
    void this.servico.iniciar();
  }

  protected periodo(): string {
    const previa = this.servico.previa();
    return previa ? formatarPeriodoIso(previa.inicio, previa.fim) : '';
  }

  protected empresa(): string {
    return this.servico.nomeEmpresa() || 'a empresa deste período';
  }

  protected digitarDataAviso(
    evento: Event,
    destinatario: DestinatarioAviso,
  ): void {
    this.servico.digitarAviso(
      destinatario,
      (evento.target as HTMLInputElement).value,
    );
  }
}
