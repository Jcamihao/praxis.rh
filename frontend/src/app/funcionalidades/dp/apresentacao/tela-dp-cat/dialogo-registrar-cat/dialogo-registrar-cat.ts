import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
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
import { ROTULOS_TIPO_CAT, TIPOS_CAT } from '../../../dominio/cat';
import { mascararDataHora } from '../../../dominio/data-dp';
import {
  LIMITE_NATUREZA_CAT,
  validarCat,
  type FormularioCat,
} from '../../../dominio/formularios/formulario-cat';
import type { ErrosFormulario } from '../../../dominio/formularios/mensagens-formulario';
import { AJUDA_DADO_DE_SAUDE } from '../../../dominio/textos-dp';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { AvisoPrazos } from '../../aviso-prazos/aviso-prazos';
import { CampoDp, idErroCampo } from '../../campo-dp/campo-dp';
import type { OpcaoPessoaDp } from '../../opcoes-pessoa-dp';
import type { OpcaoAfastamentoCat } from '../tela-dp-cat.service';

const TAMANHO_DATA_HORA = 16;

type FormularioCatCompleto = Required<FormularioCat>;

export const FORMULARIO_CAT_VAZIO: FormularioCatCompleto = {
  vinculoId: '',
  dataHora: '',
  tipo: '',
  natureza: '',
  afastamentoId: '',
};

/** Modal "Registrar CAT": valida no cliente e entrega o formulário; quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-registrar-cat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    AvisoPrazos,
    CampoDp,
    ChipsEscolha,
    DialogoModal,
    DicaSensivel,
  ],
  templateUrl: './dialogo-registrar-cat.html',
  styleUrl: './dialogo-registrar-cat.scss',
})
export class DialogoRegistrarCat {
  readonly pessoas = input.required<OpcaoPessoaDp[]>();
  /** Todos os afastamentos; o seletor mostra só os da pessoa escolhida. */
  readonly afastamentos = input<OpcaoAfastamentoCat[]>([]);
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly registrar = output<FormularioCat>();
  readonly fechar = output<void>();

  protected readonly limiteNatureza = LIMITE_NATUREZA_CAT;
  protected readonly tamanhoDataHora = TAMANHO_DATA_HORA;
  protected readonly ajudaSaude = AJUDA_DADO_DE_SAUDE;
  protected readonly opcoesTipo: OpcaoChip[] = TIPOS_CAT.map((valor) => ({
    valor,
    rotulo: ROTULOS_TIPO_CAT[valor],
  }));
  protected readonly formulario =
    signal<FormularioCatCompleto>(FORMULARIO_CAT_VAZIO);
  protected readonly erros = signal<ErrosFormulario<keyof FormularioCat>>({});

  protected readonly afastamentosDaPessoa = computed(() =>
    this.afastamentos().filter(
      (afastamento) => afastamento.vinculoId === this.formulario().vinculoId,
    ),
  );
  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    const preenchido =
      f.vinculoId !== '' &&
      f.tipo !== '' &&
      f.dataHora.length === TAMANHO_DATA_HORA &&
      f.natureza.trim() !== '';
    return preenchido && !this.salvando() && !this.aviso()?.desconhecido;
  });

  protected atualizar(campo: keyof FormularioCat, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  /** Trocar a pessoa solta o afastamento escolhido: ele era de outra pessoa. */
  protected escolherPessoa(evento: Event): void {
    const vinculoId = (evento.target as HTMLSelectElement).value;
    this.formulario.update((atual) => ({
      ...atual,
      vinculoId,
      afastamentoId: '',
    }));
  }

  protected escolherAfastamento(evento: Event): void {
    this.atualizar('afastamentoId', (evento.target as HTMLSelectElement).value);
  }

  protected digitarDataHora(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const mascarado = mascararDataHora(campo.value);
    campo.value = mascarado;
    this.atualizar('dataHora', mascarado);
  }

  protected digitarNatureza(evento: Event): void {
    this.atualizar('natureza', (evento.target as HTMLInputElement).value);
  }

  protected descritoPor(campo: keyof FormularioCat): string | null {
    return this.erros()[campo] ? idErroCampo('cat-' + campo) : null;
  }

  protected confirmar(): void {
    const erros = validarCat(this.formulario());
    this.erros.set(erros);
    if (Object.keys(erros).length === 0) this.registrar.emit(this.formulario());
  }
}
