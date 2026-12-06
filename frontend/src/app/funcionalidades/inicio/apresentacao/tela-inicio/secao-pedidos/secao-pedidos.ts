import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { contar } from '../../../../../compartilhado/contar';
import { formatarPeriodoIso } from '../../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../../compartilhado/rotulo-tipo-ausencia';
import { TelaInicioService } from '../tela-inicio.service';

/** Início, seção Pedidos: aceitar, recusar e desfazer pedidos de ausência. */
@Component({
  selector: 'prax-secao-pedidos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SecaoPainel],
  templateUrl: './secao-pedidos.html',
  styleUrl: './secao-pedidos.scss',
})
export class SecaoPedidos {
  protected readonly servico = inject(TelaInicioService);
  readonly numero = input.required<string>();

  protected readonly contar = contar;
  protected readonly formatarPeriodoIso = formatarPeriodoIso;
  protected readonly rotuloTipoAusencia = rotuloTipoAusencia;
  /** "N para revisar" ou "Tudo revisado.", o texto lateral do celular. */
  protected readonly situacao = computed(() => {
    const pendentes = this.servico.dados()?.pedidos ?? 0;
    return pendentes ? `${pendentes} para revisar` : 'Tudo revisado.';
  });
}
