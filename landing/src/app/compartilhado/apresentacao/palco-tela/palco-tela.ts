import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import type { TelaApp } from '../../../funcionalidades/landing/dominio/tela-app';

const PASTA_IMAGENS = 'assets/img';

@Component({
  selector: 'div[prax-palco-tela]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './palco-tela.html',
  styleUrl: './palco-tela.scss',
  host: { class: 'stage' },
})
export class PalcoTela {
  readonly tela = input.required<TelaApp>();
  readonly tardio = input(false);

  protected readonly srcDesktop = computed(
    () => `${PASTA_IMAGENS}/${this.tela().slug}-desk-960.webp`,
  );
  protected readonly srcsetDesktop = computed(
    () =>
      `${this.srcDesktop()} 960w, ${PASTA_IMAGENS}/${this.tela().slug}-desk-1600.webp 1600w`,
  );
  protected readonly srcCelular = computed(
    () => `${PASTA_IMAGENS}/${this.tela().slug}-cel-390.webp`,
  );
  protected readonly srcsetCelular = computed(
    () =>
      `${this.srcCelular()} 390w, ${PASTA_IMAGENS}/${this.tela().slug}-cel-780.webp 780w`,
  );
  protected readonly carregamento = computed(() =>
    this.tardio() ? 'lazy' : null,
  );
  protected readonly decodificacao = computed(() =>
    this.tardio() ? 'async' : null,
  );
  protected readonly prioridade = computed(() =>
    this.tardio() ? null : 'high',
  );
}
