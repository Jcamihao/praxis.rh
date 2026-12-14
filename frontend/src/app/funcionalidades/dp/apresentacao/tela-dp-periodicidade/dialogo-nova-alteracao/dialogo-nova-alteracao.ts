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
import { Icone } from '../../../../../compartilhado/icone/icone';
import {
  validarOverridePeriodicidade,
  type FormularioOverridePeriodicidade,
} from '../../../dominio/formularios/formulario-periodicidade';
import type { ErrosFormulario } from '../../../dominio/formularios/mensagens-formulario';
import {
  CODIGOS_PERIODICIDADE,
  ROTULOS_PERIODICIDADE,
} from '../../../dominio/periodicidade';
import {
  ALTERACAO_NAO_SE_APAGA,
  ALTERACAO_VALE_A_PARTIR_DA_DATA,
} from '../../../dominio/textos-dp';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDataDp } from '../../campo-data-dp/campo-data-dp';
import { CampoDp, idErroCampo } from '../../campo-dp/campo-dp';
import type { OpcaoEmpresaPeriodicidade } from '../tela-dp-periodicidade.service';

const TAMANHO_DATA = 10;

export const FORMULARIO_OVERRIDE_VAZIO: FormularioOverridePeriodicidade = {
  empresaClienteId: '',
  codigo: '',
  vigenteDesde: '',
};

/** Modal "Nova alteração" de periodicidade: valida no cliente e entrega o formulário; quem grava é a tela. */
@Component({
  selector: 'prax-dialogo-nova-alteracao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDataDp, CampoDp, ChipsEscolha, DialogoModal, Icone],
  templateUrl: './dialogo-nova-alteracao.html',
  styleUrl: './dialogo-nova-alteracao.scss',
})
export class DialogoNovaAlteracao implements OnInit {
  readonly empresas = input.required<OpcaoEmpresaPeriodicidade[]>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly registrar = output<FormularioOverridePeriodicidade>();
  readonly fechar = output<void>();

  protected readonly naoSeApaga = ALTERACAO_NAO_SE_APAGA;
  protected readonly valeAPartirDaData = ALTERACAO_VALE_A_PARTIR_DA_DATA;
  protected readonly opcoesRegra: OpcaoChip[] = CODIGOS_PERIODICIDADE.map(
    (valor) => ({ valor, rotulo: ROTULOS_PERIODICIDADE[valor] }),
  );
  protected readonly formulario = signal<FormularioOverridePeriodicidade>(
    FORMULARIO_OVERRIDE_VAZIO,
  );
  protected readonly erros = signal<
    ErrosFormulario<keyof FormularioOverridePeriodicidade>
  >({});

  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    const preenchido =
      f.empresaClienteId !== '' &&
      f.codigo !== '' &&
      f.vigenteDesde.length === TAMANHO_DATA;
    return preenchido && !this.salvando() && !this.aviso()?.desconhecido;
  });

  ngOnInit(): void {
    const unica = this.empresas()[0];
    if (this.empresas().length === 1 && unica) {
      this.atualizar('empresaClienteId', unica.id);
    }
  }

  protected atualizar(
    campo: keyof FormularioOverridePeriodicidade,
    valor: string,
  ): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  protected escolherEmpresa(evento: Event): void {
    this.atualizar(
      'empresaClienteId',
      (evento.target as HTMLSelectElement).value,
    );
  }

  protected descritoPor(
    campo: keyof FormularioOverridePeriodicidade,
  ): string | null {
    return this.erros()[campo] ? idErroCampo('ovr-' + campo) : null;
  }

  protected confirmar(): void {
    const erros = validarOverridePeriodicidade(this.formulario());
    this.erros.set(erros);
    if (Object.keys(erros).length === 0) this.registrar.emit(this.formulario());
  }
}
