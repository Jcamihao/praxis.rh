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
import {
  AVISO_AUTORIZACAO_DESCONTO,
  centavosDoTexto,
  ROTULO_TIPO_DESCONTO,
  TIPOS_DESCONTO,
  type TipoDesconto,
} from '../../../dominio/folha';

export type DadosDesconto = {
  vinculoId: string;
  tipo: TipoDesconto;
  valor: string;
  descricao: string;
  data: string;
  referencia: string;
};

/** Modal "Propor desconto": pessoa, tipo, valor, autorização escrita e referência do documento. */
@Component({
  selector: 'prax-dialogo-desconto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal, Icone],
  templateUrl: './dialogo-desconto.html',
  styleUrl: './dialogo-desconto.scss',
})
export class DialogoDesconto {
  readonly pessoas = input.required<{ vinculoId: string; nome: string }[]>();
  readonly erro = input<string | null>(null);
  readonly enviando = input(false);
  readonly propor = output<DadosDesconto>();
  readonly fechar = output<void>();

  protected readonly tipos = TIPOS_DESCONTO.map((tipo) => ({
    valor: tipo,
    rotulo: ROTULO_TIPO_DESCONTO[tipo],
  }));
  protected readonly aviso = AVISO_AUTORIZACAO_DESCONTO;
  protected readonly escolhida = signal<string | null>(null);
  protected readonly tipo = signal<TipoDesconto>('UNIFORME');
  protected readonly valor = signal('');
  protected readonly descricao = signal('');
  protected readonly data = signal('');
  protected readonly referencia = signal('');

  protected readonly vinculoId = computed(
    () => this.escolhida() ?? this.pessoas()[0]?.vinculoId ?? '',
  );
  protected readonly ehOutros = computed(() => this.tipo() === 'OUTROS');
  protected readonly dataIso = computed(() =>
    this.data() ? brParaIso(this.data()) : null,
  );
  protected readonly invalido = computed(
    () =>
      !this.vinculoId() ||
      !centavosDoTexto(this.valor()) ||
      this.dataIso() === null ||
      !this.referencia().trim() ||
      (this.ehOutros() && !this.descricao().trim()),
  );

  protected escolherPessoa(evento: Event): void {
    this.escolhida.set((evento.target as HTMLSelectElement).value);
  }

  protected escolherTipo(evento: Event): void {
    this.tipo.set((evento.target as HTMLSelectElement).value as TipoDesconto);
  }

  protected digitarValor(evento: Event): void {
    this.valor.set((evento.target as HTMLInputElement).value);
  }

  protected digitarDescricao(evento: Event): void {
    this.descricao.set((evento.target as HTMLInputElement).value);
  }

  protected digitarReferencia(evento: Event): void {
    this.referencia.set((evento.target as HTMLInputElement).value);
  }

  protected digitarData(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    campo.value = mascararData(campo.value);
    this.data.set(campo.value);
  }

  protected confirmar(): void {
    this.propor.emit({
      vinculoId: this.vinculoId(),
      tipo: this.tipo(),
      valor: this.valor(),
      descricao: this.descricao(),
      data: this.data(),
      referencia: this.referencia(),
    });
  }
}
