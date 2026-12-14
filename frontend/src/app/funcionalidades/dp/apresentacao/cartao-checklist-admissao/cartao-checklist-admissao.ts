import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { checklistDaAdmissao } from '../../dominio/checklist';
import { hojeIso } from '../../dominio/data-dp';
import { PROVEDORES_CHECKLISTS } from '../../provedores-checklists';
import {
  BlocoChecklist,
  type MarcacaoPasso,
} from '../bloco-checklist/bloco-checklist';
import { FluxoChecklists } from '../fluxo-checklists';

const NOTA_PRAZOS =
  'Prazos em dias úteis, contando feriados nacionais e os dias não úteis da conta.';

/**
 * Corpo do cartão "Checklist de admissão" no Detalhe da admissão (a seção e o título são da tela da admissão).
 * Carregado sob demanda e com provider próprio mínimo: o grupo de rotas /dp não entra no bundle inicial.
 */
@Component({
  selector: 'prax-cartao-checklist-admissao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, BlocoChecklist, EsqueletoLista, Icone],
  providers: [...PROVEDORES_CHECKLISTS, FluxoChecklists],
  templateUrl: './cartao-checklist-admissao.html',
  styleUrl: './cartao-checklist-admissao.scss',
})
export class CartaoChecklistAdmissao {
  readonly admissaoId = input.required<string>();

  protected readonly fluxo = inject(FluxoChecklists);
  protected readonly ehAdmin = inject(SessaoStore).ehAdmin;
  protected readonly hoje = hojeIso();
  protected readonly notaPrazos = NOTA_PRAZOS;
  protected readonly checklist = computed(() =>
    checklistDaAdmissao(this.fluxo.checklists(), this.admissaoId()),
  );

  constructor() {
    void this.fluxo.carregar();
  }

  protected marcar(pedido: MarcacaoPasso): Promise<void> {
    return this.fluxo.marcar(pedido.checklistId, pedido.codigo, pedido.feito);
  }
}
