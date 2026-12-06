import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { formatarDataIso } from '../../../../../compartilhado/data-iso';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { Viewport } from '../../../../../compartilhado/viewport';
import {
  formatarMinutos,
  rotuloSituacao,
  tomSituacao,
  type PessoaPainel,
} from '../../../dominio/painel';

/** Uma pessoa na lista: cabeçalho clicável e, quando aberta, os detalhes. */
@Component({
  selector: 'prax-linha-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './linha-pessoa.html',
  styleUrl: './linha-pessoa.scss',
})
export class LinhaPessoa {
  protected readonly viewport = inject(Viewport);
  readonly pessoa = input.required<PessoaPainel>();
  readonly expandida = input(false);
  readonly alternar = output<string>();

  protected readonly detalheId = computed(
    () => `detalhe-${this.pessoa().vinculoId}`,
  );
  protected readonly rotulo = rotuloSituacao;
  protected readonly tom = tomSituacao;
  protected readonly formatarDataIso = formatarDataIso;
  protected readonly formatarMinutos = formatarMinutos;

  protected aoClicar(): void {
    this.alternar.emit(this.pessoa().vinculoId);
  }
}
