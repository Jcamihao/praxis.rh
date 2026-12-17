import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { LinhaObrigacao } from '../../../../../compartilhado/linha-obrigacao/linha-obrigacao';
import { SeloRegraValidacao } from '../../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { SecaoPainel } from '../../../../../compartilhado/secao-painel/secao-painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import type { ObrigacaoInicio } from '../../../dominio/inicio';

/** Início, seção 05: obrigações que vencem no mês de hoje. Datas antecipadas vêm do backend já ajustadas. */
@Component({
  selector: 'prax-secao-obrigacoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LinhaObrigacao, SecaoPainel, SeloRegraValidacao],
  templateUrl: './secao-obrigacoes.html',
  styleUrl: './secao-obrigacoes.scss',
})
export class SecaoObrigacoes {
  protected readonly viewport = inject(Viewport);
  readonly obrigacoes = input.required<ObrigacaoInicio[]>();
  readonly numero = input.required<string>();
}
