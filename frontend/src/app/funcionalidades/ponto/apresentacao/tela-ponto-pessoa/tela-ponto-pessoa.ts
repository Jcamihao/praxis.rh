import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import {
  formatarDuracao,
  formatarSaldo,
  NOMES_DIAS,
  rotuloMes,
  validarAjusteBanco,
  validarJornada,
  type JornadaPonto,
  type MarcacaoPonto,
} from '../../dominio/ponto';
import { TelaPontoPessoaService } from './tela-ponto-pessoa.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Ponto de uma pessoa: mês, jornada, ajustes de banco e feriados. Telas simples, no kit (fora do design). */
@Component({
  selector: 'prax-tela-ponto-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, RouterLink],
  providers: [TelaPontoPessoaService],
  templateUrl: './tela-ponto-pessoa.html',
  styleUrl: './tela-ponto-pessoa.scss',
})
export class TelaPontoPessoa {
  protected readonly servico = inject(TelaPontoPessoaService);
  private readonly rota = inject(ActivatedRoute);
  protected readonly nomesDias = NOMES_DIAS.map((rotulo, valor) => ({
    valor,
    rotulo,
  }));
  protected readonly formatarDuracao = formatarDuracao;
  protected readonly formatarSaldo = formatarSaldo;
  protected readonly formatarDataIso = formatarDataIso;
  protected readonly rotuloMes = rotuloMes;

  // Formulários: estado de tela, valores validados por dominio/ponto antes do envio.
  protected readonly jornadaEntrada = signal('09:00');
  protected readonly jornadaMinutos = signal(480);
  protected readonly jornadaDias = signal<number[]>([1, 2, 3, 4, 5]);
  protected readonly ajusteDia = signal('');
  protected readonly ajusteMinutos = signal<number | null>(null);
  protected readonly ajusteMotivo = signal('');
  protected readonly feriadoDia = signal('');
  protected readonly feriadoNome = signal('');
  private jornadaPreenchida = false;
  protected readonly tentouJornada = signal(false);
  protected readonly tentouAjuste = signal(false);
  protected readonly tentouFeriado = signal(false);

  protected readonly problemaJornada = computed(() =>
    validarJornada({
      entradaPrevista: this.jornadaEntrada(),
      jornadaDiariaMin: this.jornadaMinutos(),
      diasUteis: this.jornadaDias(),
    }),
  );
  protected readonly problemaAjuste = computed(() =>
    validarAjusteBanco({
      dia: this.ajusteDia(),
      minutos: this.ajusteMinutos() ?? 0,
      motivo: this.ajusteMotivo(),
    }),
  );
  protected readonly problemaFeriado = computed(() => {
    if (!this.feriadoDia()) return 'Informe o dia.';
    if (!this.feriadoNome().trim()) return 'Informe o nome do feriado.';
    return null;
  });
  protected readonly diasSemRegistro = computed(() =>
    (this.servico.painel()?.mes.pendencias ?? [])
      .map((dia) => formatarDataIso(dia))
      .join(', '),
  );

  constructor() {
    void this.servico.iniciar(
      this.rota.snapshot.paramMap.get('vinculoId') ?? '',
    );
    // Quando a jornada chega da API, preenche o formulário uma vez por carregamento.
    effect(() => {
      const jornada = this.servico.painel()?.jornada;
      if (!jornada || this.jornadaPreenchida) return;
      this.jornadaPreenchida = true;
      untracked(() => this.preencherJornada(jornada));
    });
  }

  protected rotuloOrigem(marcacao: MarcacaoPonto): string {
    return marcacao.origem === 'AJUSTADA' ? 'Ajustada' : 'Registrada';
  }

  protected alternarDia(valor: number, marcado: boolean): void {
    const atuais = this.jornadaDias();
    this.jornadaDias.set(
      marcado
        ? [...atuais, valor].sort((a, b) => a - b)
        : atuais.filter((d) => d !== valor),
    );
  }

  protected async salvarJornada(): Promise<void> {
    this.tentouJornada.set(true);
    if (this.problemaJornada()) return;
    const jornada: JornadaPonto = {
      entradaPrevista: this.jornadaEntrada(),
      jornadaDiariaMin: this.jornadaMinutos(),
      diasUteis: this.jornadaDias(),
    };
    await this.servico.salvarJornada(jornada);
  }

  protected async lancarAjuste(): Promise<void> {
    this.tentouAjuste.set(true);
    if (this.problemaAjuste()) return;
    const ok = await this.servico.lancarAjuste({
      dia: this.ajusteDia(),
      minutos: this.ajusteMinutos() ?? 0,
      motivo: this.ajusteMotivo().trim(),
    });
    if (ok) {
      this.ajusteDia.set('');
      this.ajusteMinutos.set(null);
      this.ajusteMotivo.set('');
      this.tentouAjuste.set(false);
    }
  }

  protected async adicionarFeriado(): Promise<void> {
    this.tentouFeriado.set(true);
    if (this.problemaFeriado()) return;
    const ok = await this.servico.adicionarFeriado({
      dia: this.feriadoDia(),
      nome: this.feriadoNome().trim(),
    });
    if (ok) {
      this.feriadoDia.set('');
      this.feriadoNome.set('');
      this.tentouFeriado.set(false);
    }
  }

  private preencherJornada(jornada: JornadaPonto): void {
    this.jornadaEntrada.set(jornada.entradaPrevista);
    this.jornadaMinutos.set(jornada.jornadaDiariaMin);
    this.jornadaDias.set([...jornada.diasUteis]);
  }
}
