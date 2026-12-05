import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
import { EsqueletoLembretes } from './esqueleto-lembretes/esqueleto-lembretes';
import { ToastLembretes } from './toast-lembretes/toast-lembretes';
import { TelaLembretesService } from './tela-lembretes.service';

/** Lembretes: tarefas curtas da equipe, com data. Não avisam ninguém sozinhas. */
@Component({
  selector: 'prax-tela-lembretes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    DialogoApagarLembrete,
    EsqueletoLembretes,
    Icone,
    LinhaLembrete,
    PainelNovoLembrete,
    ToastLembretes,
  ],
  providers: [TelaLembretesService],
  templateUrl: './tela-lembretes.html',
  styleUrl: './tela-lembretes.scss',
})
export class TelaLembretes {
  protected readonly servico = inject(TelaLembretesService);
  protected readonly rotuloData = rotuloData;
  protected readonly tomDe = tomDe;
  protected readonly mascararData = mascararData;
  protected readonly tamanhoMaximo = TAMANHO_TITULO_MAX;

  constructor() {
    void this.servico.atualizar();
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
