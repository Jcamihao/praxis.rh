import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import type { TipoAssinado } from '../../../dominio/estado-bloco-assinatura';
import { CONFERENCIA_DA_ASSINATURA } from '../../../dominio/textos-dp';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { RotuloSaude } from '../../rotulo-saude/rotulo-saude';

export type ItemResumoAssinatura = { rotulo: string; valor: string };

/** Modal de conferência: mostra o que será assinado e pede a confirmação. Quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-assinar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal, RotuloSaude],
  templateUrl: './dialogo-assinar.html',
  styleUrl: './dialogo-assinar.scss',
})
export class DialogoAssinar {
  readonly tipo = input.required<TipoAssinado>();
  readonly resumo = input.required<ItemResumoAssinatura[]>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly assinando = input(false);
  /** O resumo foi relido depois de um "conteúdo mudou": o botão assina a versão atual. */
  readonly versaoAtualizada = input(false);
  readonly confirmar = output<void>();
  readonly fechar = output<void>();

  protected readonly conferencia = CONFERENCIA_DA_ASSINATURA;
  protected readonly titulo = computed(() => `Assinar ${this.tipo()}`);
  protected readonly rotuloConfirmar = computed(() =>
    this.versaoAtualizada() ? 'Assinar versão atual' : 'Assinar',
  );
  protected readonly podeConfirmar = computed(
    () => !this.assinando() && !this.aviso()?.desconhecido,
  );
}
