import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { rotuloTipoAusencia } from '../../../../../compartilhado/rotulo-tipo-ausencia';
import {
  periodoValido,
  TIPOS_AUSENCIA,
  type NovoPedido,
  type TipoAusencia,
} from '../../../dominio/ausencias';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

export type OpcaoPessoa = { vinculoId: string; nome: string };

/** Diálogo "Novo pedido": feito pela equipe do escritório. Valida o período aqui e deixa a regra para a API. */
@Component({
  selector: 'prax-dialogo-novo-pedido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-novo-pedido.html',
  styleUrl: './dialogo-novo-pedido.scss',
})
export class DialogoNovoPedido {
  readonly pessoas = input.required<OpcaoPessoa[]>();
  readonly hoje = input('');
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<NovoPedido>();
  readonly fechar = output<void>();

  protected readonly tipos = TIPOS_AUSENCIA.map((valor) => ({
    valor,
    rotulo: rotuloTipoAusencia(valor),
  }));
  protected readonly vinculoId = signal('');
  protected readonly tipo = signal<TipoAusencia>('FERIAS');
  protected readonly inicio = signal('');
  protected readonly fim = signal('');
  protected readonly observacao = signal('');
  protected readonly tentou = signal(false);

  protected readonly problema = computed(() => {
    if (!this.vinculoId()) return 'Escolha uma pessoa.';
    if (!this.inicio() || !this.fim()) return 'Informe o início e o fim.';
    if (!periodoValido(this.inicio(), this.fim())) {
      return 'O fim não pode ser antes do início.';
    }
    return null;
  });

  protected enviar(): void {
    this.tentou.set(true);
    const problema = this.problema();
    if (problema || this.ocupado()) return;
    const texto = this.observacao().trim();
    this.salvar.emit({
      vinculoId: this.vinculoId(),
      tipo: this.tipo(),
      inicio: this.inicio(),
      fim: this.fim(),
      ...(texto ? { observacao: texto } : {}),
    });
  }
}
