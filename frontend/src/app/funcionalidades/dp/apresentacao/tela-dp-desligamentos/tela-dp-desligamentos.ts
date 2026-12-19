import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { VazioDp } from '../vazio-dp/vazio-dp';
import {
  TelaDpDesligamentosService,
  type LinhaTela,
} from './tela-dp-desligamentos.service';

function valorDoCampo(evento: Event): string {
  const alvo = evento.target;
  return alvo instanceof HTMLSelectElement ? alvo.value : '';
}

/** DP desligamentos: processos da empresa com prazo de pagamento, motivo e estado. */
@Component({
  selector: 'prax-tela-dp-desligamentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CabecalhoFolha, EstadoTelaDp, PilulaDp, RouterLink, VazioDp],
  providers: [TelaDpDesligamentosService],
  templateUrl: './tela-dp-desligamentos.html',
  styleUrl: './tela-dp-desligamentos.scss',
})
export class TelaDpDesligamentos {
  protected readonly servico = inject(TelaDpDesligamentosService);
  protected readonly formatarData = isoParaBr;

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }

  protected escolherEmpresa(evento: Event): void {
    this.servico.escolherEmpresa(valorDoCampo(evento));
  }

  protected rotuloDaLinha(linha: LinhaTela): string {
    return `${linha.cargo}, desligamento em ${isoParaBr(linha.dataFato)}`;
  }
}
