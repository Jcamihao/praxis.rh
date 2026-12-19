import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { Icone } from '../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { SeloRegraValidacao } from '../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { MOTIVOS_DESLIGAMENTO } from '../../dominio/desligamento';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { pilulaDaSituacao } from '../pilula-situacao-desligamento';
import { TelaDpDesligamentoService } from './tela-dp-desligamento.service';

function valorDoCampo(evento: Event): string {
  const alvo = evento.target;
  return alvo instanceof HTMLSelectElement ? alvo.value : '';
}

/** DP desligamento: motivo, orientações, data de pagamento, estado e dossiê (CSV). */
@Component({
  selector: 'prax-tela-dp-desligamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CabecalhoFolha,
    EstadoTelaDp,
    Icone,
    PilulaDp,
    RouterLink,
    SeloRegraValidacao,
  ],
  providers: [TelaDpDesligamentoService],
  templateUrl: './tela-dp-desligamento.html',
  styleUrl: './tela-dp-desligamento.scss',
})
export class TelaDpDesligamento {
  protected readonly servico = inject(TelaDpDesligamentoService);
  protected readonly motivos = MOTIVOS_DESLIGAMENTO;
  protected readonly formatarData = isoParaBr;
  protected readonly pilulaDaSituacao = pilulaDaSituacao;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }

  /** Depois de gravar (ou não), o seletor mostra o motivo que ficou guardado. */
  protected async mudarMotivo(evento: Event): Promise<void> {
    const seletor = evento.target;
    if (!(seletor instanceof HTMLSelectElement)) return;
    await this.servico.escolherMotivo(valorDoCampo(evento));
    seletor.value = this.servico.motivoGuardado() ?? '';
  }

  protected async registrarPagamento(campo: HTMLInputElement): Promise<void> {
    await this.servico.registrarPagamento(campo.value);
    campo.value = this.servico.pagamentoGuardado();
  }
}
