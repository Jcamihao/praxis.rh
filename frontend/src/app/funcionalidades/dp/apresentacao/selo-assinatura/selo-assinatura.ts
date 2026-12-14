import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { NomeIcone } from '../../../../compartilhado/icone/icone';
import { ROTULOS_SELO, type SituacaoSelo } from '../../dominio/assinatura';
import { PilulaDp, type TomPilulaDp } from '../pilula-dp/pilula-dp';

const ESTILO_POR_SELO: Record<
  SituacaoSelo,
  { icone: NomeIcone; tom: TomPilulaDp }
> = {
  ok: { icone: 'check', tom: 'azul' },
  none: { icone: 'lapis', tom: 'branco' },
  alterado: { icone: 'triangle-alert', tom: 'rosa' },
  invalido: { icone: 'shield-alert', tom: 'rosa' },
  corrigido: { icone: 'recarregar', tom: 'cinza' },
};

/** Selo de assinatura: pílula com ícone e texto (nunca só cor), pequena o bastante para uma linha de lista. */
@Component({
  selector: 'prax-selo-assinatura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PilulaDp],
  template:
    '<prax-pilula-dp [rotulo]="texto()" [tom]="estilo().tom" [icone]="estilo().icone" />',
})
export class SeloAssinatura {
  readonly situacao = input.required<SituacaoSelo>();
  /** Troca o texto padrão (o bloco diz "Conteúdo íntegro" no lugar de "Assinado"). */
  readonly rotulo = input<string | null>(null);

  protected readonly estilo = computed(() => ESTILO_POR_SELO[this.situacao()]);
  protected readonly texto = computed(
    () => this.rotulo() ?? ROTULOS_SELO[this.situacao()],
  );
}
