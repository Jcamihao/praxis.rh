import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone, type NomeIcone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { EstadoTelaDp } from '../../../dp/apresentacao/estado-tela-dp/estado-tela-dp';
import {
  PilulaDp,
  type FormaPilulaDp,
  type TomPilulaDp,
} from '../../../dp/apresentacao/pilula-dp/pilula-dp';
import { VazioDp } from '../../../dp/apresentacao/vazio-dp/vazio-dp';
import type {
  EstadoPendencia,
  OrigemPendencia,
} from '../../../dp/dominio/pendencia';
import { PROVEDORES_PENDENCIAS_DP } from '../../../dp/provedores-pendencias';
import { SugeridosDpService } from './sugeridos-dp.service';

const PILULA_POR_ESTADO: Record<
  EstadoPendencia,
  { tom: TomPilulaDp; forma: FormaPilulaDp }
> = {
  SUGERIDA: { tom: 'amarelo', forma: 'anel' },
  ACEITA: { tom: 'azul', forma: 'cheio' },
  DISPENSADA: { tom: 'cinza', forma: 'traco' },
  RESOLVIDA: { tom: 'periwinkle', forma: 'quadrado' },
};

const ICONE_POR_ORIGEM: Record<OrigemPendencia, NomeIcone> = {
  DOCUMENTO_VENCENDO: 'arquivo',
  ATESTADO_SOMA: 'calendar-range',
  AFASTAMENTO_PRAZO: 'ausencias',
  CHECKLIST_PASSO_VENCIDO: 'clipboard-list',
  ASO_VENCENDO: 'admissoes',
  ASO_RETORNO: 'file-plus',
  CAT_PRAZO: 'triangle-alert',
  AUSENCIA_EM_FERIAS: 'ausencias',
  // Sem icone de cronometro nem de documento com alerta no kit: escolha provisoria (ver relatorio).
  FOLHA_MESTRE_INCOMPLETO: 'triangle-alert',
  FOLHA_ATRASADA: 'wallet',
  OBRIGACAO_VENCENDO: 'calendar-range',
  FOLHA_TETO_HE: 'ponto',
};

/** Lembretes sugeridos pelo DP (ASO a vencer, CAT, etc.): aceitar vira lembrete, dispensar tira da fila. */
@Component({
  selector: 'prax-secao-sugeridos-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EstadoTelaDp, Icone, PilulaDp, RouterLink, SecaoEditorial, VazioDp],
  providers: [PROVEDORES_PENDENCIAS_DP, SugeridosDpService],
  templateUrl: './secao-sugeridos-dp.html',
  styleUrl: './secao-sugeridos-dp.scss',
})
export class SecaoSugeridosDp {
  protected readonly servico = inject(SugeridosDpService);
  /** Nasceu um lembrete: a lista de lembretes da tela precisa recarregar. */
  readonly aceitou = output<void>();
  protected readonly pilulaDe = (estado: EstadoPendencia) =>
    PILULA_POR_ESTADO[estado];
  protected readonly iconeDe = (origem: OrigemPendencia) =>
    ICONE_POR_ORIGEM[origem];

  constructor() {
    void this.servico.iniciar();
  }

  protected async aceitar(id: string): Promise<void> {
    if (await this.servico.aceitar(id)) this.aceitou.emit();
  }

  protected dispensar(id: string): void {
    void this.servico.dispensar(id);
  }
}
