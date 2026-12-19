import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import {
  formatarRegistradoEm,
  rotuloCompetencia,
} from '../../dominio/conferencia';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { TelaDpConferenciaService } from './tela-dp-conferencia.service';

function valorDoCampo(evento: Event): string {
  const alvo = evento.target;
  return alvo instanceof HTMLInputElement || alvo instanceof HTMLSelectElement
    ? alvo.value
    : '';
}

/** DP conferência antes do fechamento: scorecard do mês, registro da conferência e histórico. */
@Component({
  selector: 'prax-tela-dp-conferencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CabecalhoFolha, EstadoTelaDp, PilulaDp, VazioDp],
  providers: [TelaDpConferenciaService],
  templateUrl: './tela-dp-conferencia.html',
  styleUrl: './tela-dp-conferencia.scss',
})
export class TelaDpConferencia {
  protected readonly servico = inject(TelaDpConferenciaService);
  protected readonly formatarRegistro = formatarRegistradoEm;
  protected readonly rotuloCompetencia = rotuloCompetencia;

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

  protected registrar(): void {
    void this.servico.registrar();
  }

  protected relerRegistro(): void {
    void this.servico.relerRegistro();
  }
}
