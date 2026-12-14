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
import {
  ESPECIES_AFASTAMENTO,
  ROTULOS_ESPECIE,
} from '../../../dominio/afastamento';
import {
  LIMITE_OBSERVACAO_AFASTAMENTO,
  validarAfastamento,
  type FormularioAfastamento,
} from '../../../dominio/formularios/formulario-afastamento';
import type { ErrosFormulario } from '../../../dominio/formularios/mensagens-formulario';
import { AJUDA_DADO_DE_SAUDE } from '../../../dominio/textos-dp';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDataDp } from '../../campo-data-dp/campo-data-dp';
import { CampoDp, idErroCampo } from '../../campo-dp/campo-dp';

export type OpcaoPessoaDp = { vinculoId: string; rotulo: string };

const TAMANHO_DATA = 10;

/** Modal "Novo afastamento": valida no cliente e entrega o formulário; quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-novo-afastamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CampoDataDp,
    CampoDp,
    ChipsEscolha,
    DialogoModal,
    DicaSensivel,
  ],
  templateUrl: './dialogo-novo-afastamento.html',
  styleUrl: './dialogo-novo-afastamento.scss',
})
export class DialogoNovoAfastamento {
  readonly pessoas = input.required<OpcaoPessoaDp[]>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly registrar = output<FormularioAfastamento>();
  readonly fechar = output<void>();

  protected readonly limite = LIMITE_OBSERVACAO_AFASTAMENTO;
  protected readonly ajudaSaude = AJUDA_DADO_DE_SAUDE;
  protected readonly opcoesEspecie: OpcaoChip[] = ESPECIES_AFASTAMENTO.map(
    (valor) => ({
      valor,
      rotulo: ROTULOS_ESPECIE[valor],
    }),
  );
  protected readonly formulario = signal<FormularioAfastamento>({
    vinculoId: '',
    especie: '',
    inicio: '',
    fim: '',
    observacao: '',
  });
  protected readonly erros = signal<
    ErrosFormulario<keyof FormularioAfastamento>
  >({});

  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    const preenchido =
      f.vinculoId !== '' &&
      f.especie !== '' &&
      f.inicio.length === TAMANHO_DATA;
    return preenchido && !this.salvando() && !this.aviso()?.desconhecido;
  });

  protected atualizar(campo: keyof FormularioAfastamento, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  protected escolherPessoa(evento: Event): void {
    this.atualizar('vinculoId', (evento.target as HTMLSelectElement).value);
  }

  protected digitarObservacao(evento: Event): void {
    this.atualizar('observacao', (evento.target as HTMLTextAreaElement).value);
  }

  protected descritoPor(campo: keyof FormularioAfastamento): string | null {
    return this.erros()[campo] ? idErroCampo('afastamento-' + campo) : null;
  }

  protected confirmar(): void {
    const erros = validarAfastamento(this.formulario());
    this.erros.set(erros);
    if (Object.keys(erros).length === 0) this.registrar.emit(this.formulario());
  }
}
