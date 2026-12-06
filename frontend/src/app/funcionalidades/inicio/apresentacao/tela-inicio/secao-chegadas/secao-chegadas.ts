import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import type { ChegadaInicio } from '../../../dominio/inicio';
import { montarLinhaDoTempo } from '../../../dominio/linha-do-tempo';

/** Quantas entradas a lista do celular mostra (o resto vai para a tela Ponto), como no kit Mobile. */
export const ENTRADAS_NO_CELULAR = 6;

/** Início, seção Chegadas: linha do tempo no desktop e lista vertical no celular. */
@Component({
  selector: 'prax-secao-chegadas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SecaoPainel],
  templateUrl: './secao-chegadas.html',
  styleUrl: './secao-chegadas.scss',
})
export class SecaoChegadas {
  protected readonly viewport = inject(Viewport);
  readonly chegadas = input.required<ChegadaInicio[]>();
  readonly numero = input.required<string>();

  protected readonly linha = computed(() => {
    const chegadas = this.chegadas();
    return chegadas.length ? montarLinhaDoTempo(chegadas) : null;
  });
  protected readonly visiveisNoCelular = computed(() =>
    (this.linha()?.entradas ?? []).slice(0, ENTRADAS_NO_CELULAR),
  );
}
