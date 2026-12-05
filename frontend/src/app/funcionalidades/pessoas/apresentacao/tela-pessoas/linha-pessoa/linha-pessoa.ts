import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { formatarDataIso } from '../../../../../compartilhado/data-iso';
import {
  formaSituacao,
  formatarMinutos,
  rotuloSituacao,
  type PessoaPainel,
} from '../../../dominio/painel';

/** Uma pessoa na lista: cabeçalho clicável e, quando aberta, os detalhes. */
@Component({
  selector: 'prax-linha-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './linha-pessoa.html',
  styleUrl: './linha-pessoa.scss',
})
export class LinhaPessoa {
  readonly pessoa = input.required<PessoaPainel>();
  readonly expandida = input(false);
  readonly alternar = output<string>();

  protected readonly detalheId = computed(
    () => `detalhe-${this.pessoa().vinculoId}`,
  );
  protected readonly rotulo = rotuloSituacao;
  protected readonly forma = formaSituacao;
  protected readonly formatarDataIso = formatarDataIso;
  protected readonly formatarMinutos = formatarMinutos;

  protected aoClicar(): void {
    this.alternar.emit(this.pessoa().vinculoId);
  }
}
