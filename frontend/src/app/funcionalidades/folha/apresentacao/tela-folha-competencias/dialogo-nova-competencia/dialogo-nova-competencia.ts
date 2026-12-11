import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { NOMES_MESES } from '../../../dominio/folha';

/** Modal "Nova competência" (F1): escolhe o mês do ano aberto. */
@Component({
  selector: 'prax-dialogo-nova-competencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal, Icone],
  templateUrl: './dialogo-nova-competencia.html',
  styleUrl: './dialogo-nova-competencia.scss',
})
export class DialogoNovaCompetencia {
  readonly meses = input.required<number[]>();
  readonly mesInicial = input.required<number>();
  readonly rodape = input('');
  readonly erro = input<string | null>(null);
  readonly criando = input(false);
  readonly criar = output<number>();
  readonly fechar = output<void>();

  protected readonly nomes = NOMES_MESES;
  protected readonly escolhido = signal<number | null>(null);

  protected mesAtual(): number {
    return this.escolhido() ?? this.mesInicial();
  }

  protected escolher(evento: Event): void {
    this.escolhido.set(Number((evento.target as HTMLSelectElement).value));
  }
}
