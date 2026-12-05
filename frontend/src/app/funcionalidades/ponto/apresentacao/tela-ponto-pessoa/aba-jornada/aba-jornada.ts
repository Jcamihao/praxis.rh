import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { SeletorDias } from '../../../../../compartilhado/seletor-dias/seletor-dias';
import { CampoFormulario } from '../../../../pessoas/apresentacao/campo-formulario/campo-formulario';
import {
  chipsParaDiasUteis,
  diasUteisParaChips,
  errosJornada,
  JORNADA_PADRAO,
  mascararHora,
  resumoJornada,
  textoHoras,
} from '../../../dominio/mes-ponto';
import type { JornadaPonto } from '../../../dominio/ponto';
import { TelaPontoPessoaService } from '../tela-ponto-pessoa.service';

const MINIMO = 60;
const MAXIMO = 720;

/** Aba Jornada: entrada prevista, jornada diária (1 a 12 h) e dias úteis (Stepper e WeekdayPicker do design). */
@Component({
  selector: 'prax-aba-jornada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoFormulario, Icone, SecaoEditorial, SeletorDias],
  templateUrl: './aba-jornada.html',
  styleUrl: './aba-jornada.scss',
})
export class AbaJornada {
  protected readonly servico = inject(TelaPontoPessoaService);
  readonly jornada = input.required<JornadaPonto>();

  protected readonly entrada = signal(JORNADA_PADRAO.entradaPrevista);
  protected readonly minutos = signal(JORNADA_PADRAO.jornadaDiariaMin);
  protected readonly dias = signal(
    diasUteisParaChips(JORNADA_PADRAO.diasUteis),
  );
  protected readonly tentou = signal(false);
  private preenchida = false;

  protected readonly mascararHora = mascararHora;
  protected readonly horasTexto = computed(() => textoHoras(this.minutos()));
  protected readonly ligados = computed(
    () => this.dias().filter(Boolean).length,
  );
  protected readonly resumo = computed(() =>
    resumoJornada(this.ligados(), this.minutos()),
  );
  protected readonly erros = computed(() =>
    this.tentou() ? errosJornada(this.entrada(), this.ligados()) : {},
  );
  protected readonly noMinimo = computed(() => this.minutos() <= MINIMO);
  protected readonly noMaximo = computed(() => this.minutos() >= MAXIMO);

  constructor() {
    // A jornada da API preenche o formulário uma vez; trocar de mês não apaga o que a pessoa digitou.
    effect(() => {
      const jornada = this.jornada();
      if (this.preenchida) return;
      this.preenchida = true;
      untracked(() => this.preencher(jornada));
    });
  }

  protected passo(delta: number): void {
    this.minutos.update((m) => Math.min(MAXIMO, Math.max(MINIMO, m + delta)));
  }

  protected voltarAoPadrao(): void {
    this.preencher(JORNADA_PADRAO);
    this.tentou.set(false);
  }

  protected async salvar(): Promise<void> {
    this.tentou.set(true);
    if (Object.keys(errosJornada(this.entrada(), this.ligados())).length)
      return;
    await this.servico.salvarJornada({
      entradaPrevista: this.entrada(),
      jornadaDiariaMin: this.minutos(),
      diasUteis: chipsParaDiasUteis(this.dias()),
    });
  }

  private preencher(jornada: JornadaPonto): void {
    this.entrada.set(jornada.entradaPrevista);
    this.minutos.set(jornada.jornadaDiariaMin);
    this.dias.set(diasUteisParaChips(jornada.diasUteis));
  }
}
