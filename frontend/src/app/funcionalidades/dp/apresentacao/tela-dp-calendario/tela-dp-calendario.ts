import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { LinhaObrigacao } from '../../../../compartilhado/linha-obrigacao/linha-obrigacao';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { SeloRegraValidacao } from '../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import type { EstadoObrigacao } from '../../dominio/calendario';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { VazioDp } from '../vazio-dp/vazio-dp';
import {
  TelaDpCalendarioService,
  type LinhaTela,
} from './tela-dp-calendario.service';

function valorDoCampo(evento: Event): string {
  const alvo = evento.target;
  return alvo instanceof HTMLInputElement || alvo instanceof HTMLSelectElement
    ? alvo.value
    : '';
}

/** DP calendário de obrigações: empresa e mês, estado de cada obrigação e responsável. */
@Component({
  selector: 'prax-tela-dp-calendario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CabecalhoFolha,
    EstadoTelaDp,
    Icone,
    LinhaObrigacao,
    PilulaDp,
    SeloRegraValidacao,
    VazioDp,
  ],
  providers: [TelaDpCalendarioService],
  templateUrl: './tela-dp-calendario.html',
  styleUrl: './tela-dp-calendario.scss',
})
export class TelaDpCalendario {
  protected readonly servico = inject(TelaDpCalendarioService);

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }

  protected escolherEmpresa(evento: Event): void {
    this.servico.escolherEmpresa(valorDoCampo(evento));
  }

  protected escolherCompetencia(evento: Event): void {
    this.servico.escolherCompetencia(valorDoCampo(evento));
  }

  protected mudarEstado(linha: LinhaTela, para: EstadoObrigacao): void {
    void this.servico.mudarEstado(linha.codigo, para);
  }

  /** Depois de gravar (ou não), o seletor mostra o responsável que ficou guardado. */
  protected async mudarResponsavel(
    linha: LinhaTela,
    evento: Event,
  ): Promise<void> {
    const seletor = evento.target;
    if (!(seletor instanceof HTMLSelectElement)) return;
    await this.servico.mudarResponsavel(linha.codigo, seletor.value || null);
    seletor.value = this.servico.responsavelDe(linha.codigo) ?? '';
  }
}
