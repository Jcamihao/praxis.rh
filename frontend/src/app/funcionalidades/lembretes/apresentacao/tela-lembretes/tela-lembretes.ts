import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import { DialogoApagarLembrete } from './dialogo-apagar-lembrete/dialogo-apagar-lembrete';
import { DialogoNovoLembrete } from './dialogo-novo-lembrete/dialogo-novo-lembrete';
import { rotuloPrazo, type Lembrete } from '../../dominio/lembrete';
import { hojeIsoSaoPaulo } from '../../../../compartilhado/dominio/data-sao-paulo';
import { TelaLembretesService } from './tela-lembretes.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Lembretes (Rodada 2): tarefas curtas com data. Não avisam ninguém sozinhas. */
@Component({
  selector: 'prax-tela-lembretes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoNovoLembrete, DialogoApagarLembrete, Icone],
  providers: [TelaLembretesService],
  templateUrl: './tela-lembretes.html',
  styleUrl: './tela-lembretes.scss',
})
export class TelaLembretes {
  protected readonly servico = inject(TelaLembretesService);
  protected readonly hoje = hojeIsoSaoPaulo();
  protected readonly rotuloPrazo = rotuloPrazo;
  protected readonly formatarDataIso = formatarDataIso;

  constructor() {
    void this.servico.atualizar();
  }

  protected alternar(item: Lembrete): void {
    void this.servico.alternarConclusao(item);
  }

  protected pedirApagar(item: Lembrete): void {
    this.servico.pedirApagar(item);
  }

  protected confirmarApagar(): void {
    void this.servico.confirmarApagar();
  }

  protected salvarNovo(dados: { titulo: string; venceEm: string }): void {
    void this.servico.salvarNovo(dados.titulo, dados.venceEm);
  }
}
