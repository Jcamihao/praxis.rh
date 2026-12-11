import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import {
  CampoDuracao,
  type ValorDuracao,
} from '../../../../../compartilhado/campo-duracao/campo-duracao';
import { ChipsEscolha } from '../../../../../compartilhado/chips-escolha/chips-escolha';
import {
  brParaIso,
  isoParaBr,
  mascararData,
} from '../../../../../compartilhado/data-br';
import { hojeIsoSaoPaulo } from '../../../../../compartilhado/dominio/data-sao-paulo';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { CampoFormulario } from '../../../../pessoas/apresentacao/campo-formulario/campo-formulario';
import {
  diaMes,
  errosAjusteBanco,
  minutosDoAjuste,
  semanaAbreviada,
  type ErrosAjusteBanco,
  type FormAjusteBanco,
} from '../../../dominio/mes-ponto';
import {
  formatarDuracao,
  formatarSaldo,
  type AjustePonto,
} from '../../../dominio/ponto';
import { TelaPontoPessoaService } from '../tela-ponto-pessoa.service';

const LARGURA_MAXIMA_BARRA = 720;

/** Aba Banco de horas: saldo com barra divergente, ajustes lançados e o formulário de novo ajuste. */
@Component({
  selector: 'prax-aba-banco',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CampoDuracao,
    CampoFormulario,
    ChipsEscolha,
    Icone,
    SecaoEditorial,
  ],
  templateUrl: './aba-banco.html',
  styleUrl: './aba-banco.scss',
})
export class AbaBanco {
  protected readonly servico = inject(TelaPontoPessoaService);
  readonly saldoMin = input.required<number>();
  readonly ajustes = input.required<AjustePonto[]>();

  protected readonly tipos = [
    { valor: '+', rotulo: 'Creditar' },
    { valor: '-', rotulo: 'Compensar' },
  ];
  // A referência já abre com o dia de hoje preenchido (TODAY do protótipo).
  protected readonly formulario = signal<FormAjusteBanco>({
    dia: isoParaBr(hojeIsoSaoPaulo()),
    sinal: '+',
    horas: '',
    minutos: '',
    motivo: '',
  });
  protected readonly erros = signal<ErrosAjusteBanco>({});
  protected readonly mascararData = mascararData;

  protected readonly saldoTexto = computed(() =>
    formatarSaldo(this.saldoMin()),
  );
  protected readonly saldoLegenda = computed(() =>
    this.saldoMin() >= 0 ? 'de crédito no banco' : 'a compensar',
  );
  private readonly pct = computed(
    () => Math.min(1, Math.abs(this.saldoMin()) / LARGURA_MAXIMA_BARRA) * 50,
  );
  protected readonly barraEsquerda = computed(() =>
    this.saldoMin() >= 0 ? 50 : 50 - this.pct(),
  );
  protected readonly barraLargura = computed(() => this.pct());
  protected readonly ordenados = computed(() =>
    [...this.ajustes()].sort((a, b) => b.dia.localeCompare(a.dia)),
  );
  protected readonly previa = computed(() => {
    const minutos = minutosDoAjuste(this.formulario());
    if (!minutos) return '';
    return `= ${minutos > 0 ? '+' : '−'}${formatarDuracao(Math.abs(minutos))}`;
  });
  protected readonly erroQuantidade = computed(
    () => this.erros().minutos ?? this.erros().horas ?? null,
  );

  protected rotuloDia(ajuste: AjustePonto): string {
    return `${semanaAbreviada(ajuste.dia)}, ${diaMes(ajuste.dia)}`;
  }

  protected valor(ajuste: AjustePonto): string {
    return formatarSaldo(ajuste.minutos);
  }

  protected atualizar(parte: Partial<FormAjusteBanco>): void {
    this.formulario.update((f) => ({ ...f, ...parte }));
    this.erros.set({});
  }

  protected mudouDuracao(valor: ValorDuracao): void {
    this.atualizar(valor);
  }

  protected async lancar(): Promise<void> {
    const form = this.formulario();
    const erros = errosAjusteBanco(form);
    this.erros.set(erros);
    const dia = brParaIso(form.dia);
    if (Object.keys(erros).length || !dia) return;
    const ok = await this.servico.lancarAjuste({
      dia,
      minutos: minutosDoAjuste(form),
      motivo: form.motivo.trim(),
    });
    if (ok)
      this.formulario.update((f) => ({
        ...f,
        horas: '',
        minutos: '',
        motivo: '',
      }));
  }
}
