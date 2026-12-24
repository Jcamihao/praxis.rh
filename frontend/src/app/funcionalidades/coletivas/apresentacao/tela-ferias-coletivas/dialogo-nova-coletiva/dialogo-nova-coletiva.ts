import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { brParaIso, mascararData } from '../../../../../compartilhado/data-br';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { Icone } from '../../../../../compartilhado/icone/icone';
import type { NovaColetiva } from '../../../dominio/ferias-coletivas';
import type { OpcaoEmpresa } from '../tela-ferias-coletivas.service';

export type ErrosColetiva = { inicio?: string; fim?: string };

/**
 * Diálogo "Nova férias coletivas": empresa (já vem preenchida da lista),
 * início e fim em dd/mm/aaaa. A API confere tudo de novo; o texto dela
 * chega no aviso (mapeado no serviço da tela).
 */
@Component({
  selector: 'prax-dialogo-nova-coletiva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal, Icone],
  templateUrl: './dialogo-nova-coletiva.html',
  styleUrl: './dialogo-nova-coletiva.scss',
})
export class DialogoNovaColetiva {
  readonly empresas = input.required<OpcaoEmpresa[]>();
  /** Empresa escolhida na lista; vazio quando o diálogo abre sem escolha. */
  readonly empresaInicial = input('');
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<NovaColetiva>();
  readonly fechar = output<void>();

  protected readonly empresaId = signal(this.empresaInicial());
  protected readonly inicioBr = signal('');
  protected readonly fimBr = signal('');
  protected readonly erros = signal<ErrosColetiva>({});

  protected readonly empresaEscolhida = computed(
    () =>
      this.empresas().find((empresa) => empresa.id === this.empresaId()) ??
      this.empresas()[0] ??
      null,
  );
  protected readonly escolhidaId = computed(
    () => this.empresaEscolhida()?.id ?? '',
  );
  private readonly inicio = computed(() => brParaIso(this.inicioBr()));
  private readonly fim = computed(() => brParaIso(this.fimBr()));

  protected escolherEmpresa(evento: Event): void {
    this.empresaId.set((evento.target as HTMLSelectElement).value);
  }

  protected digitarData(evento: Event, campo: 'inicio' | 'fim'): void {
    const entrada = evento.target as HTMLInputElement;
    const texto = mascararData(entrada.value);
    entrada.value = texto;
    (campo === 'inicio' ? this.inicioBr : this.fimBr).set(texto);
    if (this.erros()[campo])
      this.erros.update((erros) => ({ ...erros, [campo]: '' }));
  }

  protected enviar(): void {
    const inicio = this.inicio();
    const fim = this.fim();
    const erros: ErrosColetiva = {};
    if (!inicio) {
      erros.inicio = this.inicioBr()
        ? 'Data de início inválida. Use dd/mm/aaaa.'
        : 'Informe o início.';
    }
    if (!fim) {
      erros.fim = this.fimBr()
        ? 'Data de fim inválida. Use dd/mm/aaaa.'
        : 'Informe o fim.';
    } else if (inicio && fim < inicio) {
      erros.fim = 'O fim precisa ser no mesmo dia ou depois do início.';
    }
    this.erros.set(erros);
    const empresa = this.empresaEscolhida();
    if (Object.keys(erros).length || !empresa || !inicio || !fim) return;
    if (this.ocupado()) return;
    this.salvar.emit({ empresaClienteId: empresa.id, inicio, fim });
  }
}
