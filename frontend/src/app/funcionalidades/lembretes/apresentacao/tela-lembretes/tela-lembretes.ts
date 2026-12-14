import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { LinhaLembrete } from '../../../../compartilhado/linha-lembrete/linha-lembrete';
import {
  mascararData,
  rotuloData,
  TAMANHO_TITULO_MAX,
  tomDe,
  type Lembrete,
} from '../../dominio/lembrete';
import { DialogoApagarLembrete } from './dialogo-apagar-lembrete/dialogo-apagar-lembrete';
import { PainelNovoLembrete } from './painel-novo-lembrete/painel-novo-lembrete';
import { SecaoSugeridosDp } from '../secao-sugeridos-dp/secao-sugeridos-dp';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Toast } from '../../../../compartilhado/toast/toast';
import { TelaLembretesService } from './tela-lembretes.service';

/** Lembretes: tarefas curtas da equipe, com data. Não avisam ninguém sozinhas. */
@Component({
  selector: 'prax-tela-lembretes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    DialogoApagarLembrete,
    EsqueletoLista,
    Icone,
    LinhaLembrete,
    PainelNovoLembrete,
    SecaoSugeridosDp,
    Toast,
  ],
  providers: [TelaLembretesService],
  templateUrl: './tela-lembretes.html',
  styleUrl: './tela-lembretes.scss',
})
export class TelaLembretes {
  protected readonly servico = inject(TelaLembretesService);
  private readonly roteador = inject(Router);
  /** O bloco de sugeridos só existe com o módulo DP ligado. */
  protected readonly comDp = inject(SessaoStore).temModulo('DP');
  protected readonly rotuloData = rotuloData;
  protected readonly tomDe = tomDe;
  protected readonly mascararData = mascararData;
  protected readonly tamanhoMaximo = TAMANHO_TITULO_MAX;

  constructor() {
    void this.servico.atualizar();
  }

  protected abrirAdmissao(item: Lembrete): void {
    if (item.admissaoId)
      void this.roteador.navigate(['/admissoes', item.admissaoId]);
  }

  protected podeConcluirApagando(): boolean {
    return this.servico.paraApagar()?.situacao === 'ABERTO';
  }

  protected salvarEdicao(
    item: Lembrete,
    dados: { titulo: string; data: string },
  ): void {
    void this.servico.salvarEdicao(item, dados.titulo, dados.data);
  }
}
