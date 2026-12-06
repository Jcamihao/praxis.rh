import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Icone } from '../../../../../compartilhado/icone/icone';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import { CriarEmpresaUseCase } from '../../../aplicacao/criar-empresa.use-case';
import {
  mascararCnpj,
  validarCamposNovaEmpresa,
  type Empresa,
} from '../../../dominio/empresa';
import { mensagemDaFalha } from '../../mensagem-falha';

/** Cadastro de empresa inline, acima da lista (design Painel, "Nova Empresa."). Confere o formato antes e mostra a resposta do servidor. */
@Component({
  selector: 'prax-formulario-nova-empresa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, ReactiveFormsModule],
  templateUrl: './formulario-nova-empresa.html',
  styleUrl: './formulario-nova-empresa.scss',
})
export class FormularioNovaEmpresa {
  private readonly fb = inject(FormBuilder);
  private readonly criarEmpresa = inject(CriarEmpresaUseCase);
  private readonly campoNome =
    viewChild.required<ElementRef<HTMLInputElement>>('campoNome');

  readonly criada = output<Empresa>();
  readonly fechar = output<void>();

  protected readonly form = this.fb.nonNullable.group({
    nome: [''],
    cnpj: [''],
  });
  protected readonly salvando = signal(false);
  protected readonly erroNome = signal<string | null>(null);
  protected readonly erroCnpj = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);

  constructor() {
    // O formulário abre por um botão: o foco vai para o primeiro campo.
    afterNextRender(() => this.campoNome().nativeElement.focus());
  }

  protected aoDigitarNome(): void {
    this.erroNome.set(null);
    this.erroGeral.set(null);
  }

  protected aoDigitarCnpj(): void {
    this.erroCnpj.set(null);
    this.erroGeral.set(null);
    const controle = this.form.controls.cnpj;
    const mascarado = mascararCnpj(controle.value);
    if (mascarado !== controle.value) controle.setValue(mascarado);
  }

  protected async salvar(): Promise<void> {
    if (this.salvando()) return;
    const dados = this.form.getRawValue();
    const erros = validarCamposNovaEmpresa(dados);
    this.erroNome.set(erros.nome);
    this.erroCnpj.set(erros.cnpj);
    this.erroGeral.set(null);
    if (erros.nome || erros.cnpj) return;
    this.salvando.set(true);
    try {
      this.criada.emit(await this.criarEmpresa.executar(dados));
    } catch (falha) {
      this.mostrarFalha(falha);
    } finally {
      this.salvando.set(false);
    }
  }

  private mostrarFalha(falha: unknown): void {
    const erro = falha as ErroApi | undefined;
    if (erro?.status === 422 && /cnpj/i.test(erro.mensagem ?? '')) {
      this.erroCnpj.set('CNPJ inválido. Confira os números.');
    } else if (erro?.status === 409) {
      this.erroCnpj.set(
        mensagemDaFalha(falha, 'Essa empresa já está cadastrada.'),
      );
    } else {
      this.erroGeral.set(
        mensagemDaFalha(falha, 'Não deu para salvar a empresa. Tente de novo.'),
      );
    }
  }
}
