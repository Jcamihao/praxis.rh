import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import type { SituacaoAssinatura } from '../../dominio/assinatura';
import {
  estadoDoBlocoAssinatura,
  type TipoAssinado,
} from '../../dominio/estado-bloco-assinatura';
import { SeloAssinatura } from '../selo-assinatura/selo-assinatura';

/**
 * Bloco de assinatura (ASO e PGR): selo, quem assinou, aviso do servidor e a ação Assinar
 * (só ADMIN) ou o motivo. Quem usa abre o modal de conferência ao receber `assinar`.
 */
@Component({
  selector: 'prax-bloco-assinatura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Icone, SeloAssinatura],
  templateUrl: './bloco-assinatura.html',
  styleUrl: './bloco-assinatura.scss',
})
export class BlocoAssinatura {
  readonly tipo = input.required<TipoAssinado>();
  readonly situacao = input.required<SituacaoAssinatura>();
  readonly ehAdmin = input.required<boolean>();
  /** ASO corrigido nunca é assinado. */
  readonly corrigido = input(false);
  readonly assinar = output<void>();

  protected readonly estado = computed(() =>
    estadoDoBlocoAssinatura({
      tipo: this.tipo(),
      situacao: this.situacao(),
      corrigido: this.corrigido(),
      ehAdmin: this.ehAdmin(),
    }),
  );
}
