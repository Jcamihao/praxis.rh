import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import {
  ChipsEscolha,
  type OpcaoChip,
} from '../../../../../compartilhado/chips-escolha/chips-escolha';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { DicaSensivel } from '../../../../../compartilhado/dica-sensivel/dica-sensivel';
import {
  RESULTADOS_ASO,
  ROTULOS_RESULTADO_ASO,
  ROTULOS_TIPO_ASO,
  TIPOS_ASO,
} from '../../../dominio/aso';
import {
  LIMITE_EMISSOR_ASO,
  LIMITE_OBSERVACAO_ASO,
  validarAso,
  type FormularioAso,
} from '../../../dominio/formularios/formulario-aso';
import type { ErrosFormulario } from '../../../dominio/formularios/mensagens-formulario';
import { AJUDA_DADO_DE_SAUDE } from '../../../dominio/textos-dp';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDataDp } from '../../campo-data-dp/campo-data-dp';
import { CampoDp, idErroCampo } from '../../campo-dp/campo-dp';
import type { OpcaoPessoaDp } from '../../opcoes-pessoa-dp';

const TAMANHO_DATA = 10;
const AVISO_CORRECAO =
  'O registro anterior fica guardado e marcado como corrigido.';
const AJUDA_EMISSOR = 'Nome do médico e CRM, como estão no atestado.';

export const FORMULARIO_ASO_VAZIO: FormularioAso = {
  vinculoId: '',
  tipo: '',
  realizadaEm: '',
  resultado: '',
  emissor: '',
  observacao: '',
};

/** Modal "Registrar ASO" e "Corrigir ASO": valida no cliente e entrega o formulário; quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-registrar-aso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CampoDataDp,
    CampoDp,
    ChipsEscolha,
    DialogoModal,
    DicaSensivel,
  ],
  templateUrl: './dialogo-registrar-aso.html',
  styleUrl: './dialogo-registrar-aso.scss',
})
export class DialogoRegistrarAso implements OnInit {
  readonly pessoas = input.required<OpcaoPessoaDp[]>();
  /** Valores de partida: a pessoa vinda do Painel ou o ASO que será corrigido. */
  readonly inicial = input<Partial<FormularioAso> | null>(null);
  /** Correção: a pessoa não muda e o aviso de que o registro anterior fica guardado aparece. */
  readonly correcao = input(false);
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly registrar = output<FormularioAso>();
  readonly fechar = output<void>();

  protected readonly limiteEmissor = LIMITE_EMISSOR_ASO;
  protected readonly limiteObservacao = LIMITE_OBSERVACAO_ASO;
  protected readonly ajudaSaude = AJUDA_DADO_DE_SAUDE;
  protected readonly ajudaEmissor = AJUDA_EMISSOR;
  protected readonly avisoCorrecao = AVISO_CORRECAO;
  protected readonly opcoesTipo: OpcaoChip[] = TIPOS_ASO.map((valor) => ({
    valor,
    rotulo: ROTULOS_TIPO_ASO[valor],
  }));
  protected readonly opcoesResultado: OpcaoChip[] = RESULTADOS_ASO.map(
    (valor) => ({ valor, rotulo: ROTULOS_RESULTADO_ASO[valor] }),
  );
  protected readonly formulario = signal<FormularioAso>(FORMULARIO_ASO_VAZIO);
  protected readonly erros = signal<ErrosFormulario<keyof FormularioAso>>({});

  protected readonly titulo = computed(() =>
    this.correcao() ? 'Corrigir ASO' : 'Registrar ASO',
  );
  protected readonly rotuloSalvar = computed(() =>
    this.correcao() ? 'Salvar correção' : 'Registrar ASO',
  );
  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    const preenchido =
      f.vinculoId !== '' &&
      f.tipo !== '' &&
      f.resultado !== '' &&
      f.realizadaEm.length === TAMANHO_DATA &&
      f.emissor.trim() !== '';
    return preenchido && !this.salvando() && !this.aviso()?.desconhecido;
  });

  ngOnInit(): void {
    const inicial = this.inicial();
    if (inicial) {
      this.formulario.set({ ...FORMULARIO_ASO_VAZIO, ...inicial });
    }
  }

  protected atualizar(campo: keyof FormularioAso, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  protected escolherPessoa(evento: Event): void {
    this.atualizar('vinculoId', (evento.target as HTMLSelectElement).value);
  }

  protected digitar(campo: keyof FormularioAso, evento: Event): void {
    const controle = evento.target as HTMLInputElement | HTMLTextAreaElement;
    this.atualizar(campo, controle.value);
  }

  protected descritoPor(campo: keyof FormularioAso): string | null {
    return this.erros()[campo] ? idErroCampo('aso-' + campo) : null;
  }

  protected confirmar(): void {
    const erros = validarAso(this.formulario());
    this.erros.set(erros);
    if (Object.keys(erros).length === 0) this.registrar.emit(this.formulario());
  }
}
