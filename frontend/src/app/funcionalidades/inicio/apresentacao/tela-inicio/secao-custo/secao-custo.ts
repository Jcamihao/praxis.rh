import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { CartaoCusto } from '../../../../../compartilhado/cartao-custo/cartao-custo';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import { montarVisaoCusto } from '../../../dominio/folha-inicio';
import type { CustoInicio } from '../../../dominio/inicio';

/** Início, seção 06: custo do escritório. Só existe para ADMIN com FOLHA ligada (quem chama decide). */
@Component({
  selector: 'prax-secao-custo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CartaoCusto, SecaoPainel],
  templateUrl: './secao-custo.html',
  styleUrl: './secao-custo.scss',
})
export class SecaoCusto {
  protected readonly viewport = inject(Viewport);
  readonly custo = input.required<CustoInicio>();
  readonly numero = input.required<string>();

  protected readonly visao = computed(() => montarVisaoCusto(this.custo()));
}
