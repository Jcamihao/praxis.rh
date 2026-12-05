import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { Avatar } from '../../../../../compartilhado/avatar/avatar';
import { ChipsEscolha } from '../../../../../compartilhado/chips-escolha/chips-escolha';
import { brParaIso, mascararData } from '../../../../../compartilhado/data-br';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { DicaSensivel } from '../../../../../compartilhado/dica-sensivel/dica-sensivel';
import { PainelFerias } from './painel-ferias/painel-ferias';
import { Icone } from '../../../../../compartilhado/icone/icone';
import {
  analisarFerias,
  diasDoPeriodo,
  OPCOES_TIPO_PEDIDO,
  resumoDoPeriodo,
  TAMANHO_MOTIVO_MAX,
  validarPedido,
  type ErrosPedido,
  type NovoPedido,
  type PeriodoSaldo,
  type PessoaDoPedido,
  type TipoAusencia,
} from '../../../dominio/ausencias';

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Diálogo "Novo pedido" (design Rodada 3): pessoa por busca, tipo, datas dd/mm/aaaa, saldo e regras de férias.
 * As regras são orientação; quem decide é a API, e o texto dela aparece no aviso.
 */
@Component({
  selector: 'prax-dialogo-novo-pedido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    Avatar,
    ChipsEscolha,
    DialogoModal,
    DicaSensivel,
    Icone,
    PainelFerias,
  ],
  templateUrl: './dialogo-novo-pedido.html',
  styleUrl: './dialogo-novo-pedido.scss',
})
export class DialogoNovoPedido {
  readonly pessoas = input.required<PessoaDoPedido[]>();
  readonly hoje = input('');
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly falha = input(false);
  readonly periodos = input<PeriodoSaldo[] | null>(null);
  readonly carregandoSaldo = input(false);
  readonly salvar = output<NovoPedido>();
  readonly escolheu = output<string | null>();
  readonly fechar = output<void>();

  // Cópia por spread de propósito. No `ng test` o Vite (SSR transform) trata campo de classe que é só um
  // identificador importado como cópia feita no carregamento do módulo; o esbuild do teste carrega o
  // domínio de forma tardia (`__esm`), então a cópia sai `undefined` na rodada completa. Spread e getter
  // leem o valor na hora do uso e não sofrem isso. O build de produção não é afetado.
  protected readonly tipos = [...OPCOES_TIPO_PEDIDO];
  // Getter, não campo: ver a nota em `tipos`. Campo com identificador importado vira cópia no carregamento.
  protected get tamanhoMotivo(): number {
    return TAMANHO_MOTIVO_MAX;
  }
  protected readonly consulta = signal('');
  protected readonly pessoaId = signal('');
  protected readonly tipo = signal<TipoAusencia>('FERIAS');
  protected readonly inicioBr = signal('');
  protected readonly fimBr = signal('');
  protected readonly motivo = signal('');
  protected readonly erros = signal<ErrosPedido>({});

  protected readonly escolhida = computed(
    () => this.pessoas().find((p) => p.vinculoId === this.pessoaId()) ?? null,
  );
  protected readonly resultados = computed(() => {
    const busca = semAcento(this.consulta().trim());
    if (!busca) return [];
    return this.pessoas().filter((p) => semAcento(p.nome).includes(busca));
  });
  private readonly inicio = computed(() => brParaIso(this.inicioBr()));
  private readonly fim = computed(() => brParaIso(this.fimBr()));
  protected readonly nDias = computed(() =>
    diasDoPeriodo(this.inicio(), this.fim()),
  );
  protected readonly resumo = computed(() => {
    const inicio = this.inicio();
    const fim = this.fim();
    return this.nDias() && inicio && fim ? resumoDoPeriodo(inicio, fim) : '';
  });
  /** Saldo e regras só aparecem quando a leitura dos períodos chegou. */
  protected readonly analise = computed(() => {
    const pessoa = this.escolhida();
    const periodos = this.periodos();
    if (this.tipo() !== 'FERIAS' || !pessoa || !periodos) return null;
    return analisarFerias({
      dataAdmissao: pessoa.dataAdmissao,
      hoje: this.hoje(),
      inicio: this.inicio(),
      nDias: this.nDias(),
      periodos,
    });
  });

  protected digitarBusca(valor: string): void {
    this.consulta.set(valor);
    this.limpar('pessoa');
  }

  protected escolher(pessoa: PessoaDoPedido): void {
    this.pessoaId.set(pessoa.vinculoId);
    this.consulta.set('');
    this.escolheu.emit(pessoa.vinculoId);
  }

  protected trocar(): void {
    this.pessoaId.set('');
    this.consulta.set('');
    this.escolheu.emit(null);
  }

  protected digitarData(evento: Event, campo: 'inicio' | 'fim'): void {
    const entrada = evento.target as HTMLInputElement;
    const texto = mascararData(entrada.value);
    entrada.value = texto;
    (campo === 'inicio' ? this.inicioBr : this.fimBr).set(texto);
    this.limpar(campo);
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected enviar(): void {
    const erros = validarPedido({
      vinculoId: this.pessoaId(),
      inicioBr: this.inicioBr(),
      fimBr: this.fimBr(),
      inicio: this.inicio(),
      fim: this.fim(),
    });
    this.erros.set(erros);
    const regra = this.analise()?.erro;
    const inicio = this.inicio();
    const fim = this.fim();
    if (Object.keys(erros).length || regra || !inicio || !fim) return;
    if (this.ocupado()) return;
    const texto = this.motivo().trim();
    this.salvar.emit({
      vinculoId: this.pessoaId(),
      tipo: this.tipo(),
      inicio,
      fim,
      ...(texto ? { observacao: texto } : {}),
    });
  }

  private limpar(campo: keyof ErrosPedido): void {
    if (this.erros()[campo]) this.erros.update((e) => ({ ...e, [campo]: '' }));
  }
}
