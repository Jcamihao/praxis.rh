import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { brParaIso, mascararData } from '../../../../../compartilhado/data-br';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { centavosDoTexto } from '../../../dominio/folha';

export type DadosAdiantamento = {
  vinculoId: string;
  valor: string;
  dia: string;
};

/** Modal "Lançar adiantamento" (F2): pessoa, valor e dia planejado opcional. */
@Component({
  selector: 'prax-dialogo-adiantamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal, Icone],
  templateUrl: './dialogo-adiantamento.html',
  styleUrl: './dialogo-adiantamento.scss',
})
export class DialogoAdiantamento {
  readonly pessoas = input.required<{ vinculoId: string; nome: string }[]>();
  readonly erro = input<string | null>(null);
  readonly lancando = input(false);
  readonly lancar = output<DadosAdiantamento>();
  readonly fechar = output<void>();

  protected readonly escolhida = signal<string | null>(null);
  protected readonly valor = signal('');
  protected readonly dia = signal('');

  protected readonly vinculoId = computed(
    () => this.escolhida() ?? this.pessoas()[0]?.vinculoId ?? '',
  );
  protected readonly diaIso = computed(() =>
    this.dia() ? brParaIso(this.dia()) : '',
  );
  protected readonly invalido = computed(
    () =>
      !this.vinculoId() ||
      !centavosDoTexto(this.valor()) ||
      this.diaIso() === null,
  );

  protected escolher(evento: Event): void {
    this.escolhida.set((evento.target as HTMLSelectElement).value);
  }

  protected digitarValor(evento: Event): void {
    this.valor.set((evento.target as HTMLInputElement).value);
  }

  protected digitarDia(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    campo.value = mascararData(campo.value);
    this.dia.set(campo.value);
  }

  protected confirmar(): void {
    this.lancar.emit({
      vinculoId: this.vinculoId(),
      valor: this.valor(),
      dia: this.diaIso() ?? '',
    });
  }
}
