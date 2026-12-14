import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import {
  ChipsEscolha,
  type OpcaoChip,
} from '../../../../compartilhado/chips-escolha/chips-escolha';
import { DialogoModal } from '../../../../compartilhado/dialogo-modal/dialogo-modal';
import { DicaSensivel } from '../../../../compartilhado/dica-sensivel/dica-sensivel';
import {
  LIMITE_AGENTES_PGR,
  LIMITE_CARGO_PGR,
  validarPgr,
  type FormularioPgr,
} from '../../dominio/formularios/formulario-pgr';
import type { ErrosFormulario } from '../../dominio/formularios/mensagens-formulario';
import { GRAUS_RISCO, ROTULOS_GRAU_RISCO } from '../../dominio/pgr';
import { AJUDA_DADO_DE_SAUDE } from '../../dominio/textos-dp';
import type { AvisoModalDp } from '../aviso-modal-dp';
import { CampoDp, idErroCampo } from '../campo-dp/campo-dp';

export type OpcaoEmpresaPgr = { id: string; nome: string };

const AVISO_EDICAO =
  'Se este PGR já foi assinado, editar invalida a assinatura. Você poderá assinar de novo.';
const AJUDA_CARGO = 'Em branco vale para todos os cargos da empresa.';

export const FORMULARIO_PGR_VAZIO: FormularioPgr = {
  empresaClienteId: '',
  cargo: '',
  risco: '',
  agentes: '',
};

/** Modal "Novo PGR" e "Editar PGR": valida no cliente e entrega o formulário; quem grava é a tela. Na edição empresa e cargo não mudam (o servidor só altera grau e agentes). */
@Component({
  selector: 'prax-dialogo-pgr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDp, ChipsEscolha, DialogoModal, DicaSensivel],
  templateUrl: './dialogo-pgr.html',
  styleUrl: './dialogo-pgr.scss',
})
export class DialogoPgr implements OnInit {
  readonly empresas = input.required<OpcaoEmpresaPgr[]>();
  readonly inicial = input<Partial<FormularioPgr> | null>(null);
  readonly edicao = input(false);
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly salvar = output<FormularioPgr>();
  readonly fechar = output<void>();

  protected readonly limiteCargo = LIMITE_CARGO_PGR;
  protected readonly limiteAgentes = LIMITE_AGENTES_PGR;
  protected readonly ajudaSaude = AJUDA_DADO_DE_SAUDE;
  protected readonly ajudaCargo = AJUDA_CARGO;
  protected readonly avisoEdicao = AVISO_EDICAO;
  protected readonly opcoesGrau: OpcaoChip[] = GRAUS_RISCO.map((valor) => ({
    valor,
    rotulo: ROTULOS_GRAU_RISCO[valor],
  }));
  protected readonly formulario = signal<FormularioPgr>(FORMULARIO_PGR_VAZIO);
  protected readonly erros = signal<ErrosFormulario<keyof FormularioPgr>>({});

  protected readonly titulo = computed(() =>
    this.edicao() ? 'Editar PGR' : 'Novo PGR',
  );
  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    const preenchido =
      f.empresaClienteId !== '' && f.risco !== '' && f.agentes.trim() !== '';
    return preenchido && !this.salvando() && !this.aviso()?.desconhecido;
  });

  ngOnInit(): void {
    const inicial = this.inicial();
    if (inicial) {
      this.formulario.set({ ...FORMULARIO_PGR_VAZIO, ...inicial });
    }
  }

  protected atualizar(campo: keyof FormularioPgr, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  protected escolherEmpresa(evento: Event): void {
    this.atualizar(
      'empresaClienteId',
      (evento.target as HTMLSelectElement).value,
    );
  }

  protected digitar(campo: keyof FormularioPgr, evento: Event): void {
    const controle = evento.target as HTMLInputElement | HTMLTextAreaElement;
    this.atualizar(campo, controle.value);
  }

  protected descritoPor(campo: keyof FormularioPgr): string | null {
    return this.erros()[campo] ? idErroCampo('pgr-' + campo) : null;
  }

  protected confirmar(): void {
    const erros = validarPgr(this.formulario());
    this.erros.set(erros);
    if (Object.keys(erros).length === 0) this.salvar.emit(this.formulario());
  }
}
