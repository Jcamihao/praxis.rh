import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import { CriarEmpresaUseCase } from '../../../aplicacao/criar-empresa.use-case';
import { validarNovaEmpresa, type Empresa } from '../../../dominio/empresa';
import { mensagemDaFalha } from '../../mensagem-falha';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

/** Cadastro de empresa (TELAS-R1 §1.5). Confere o formato antes e mostra a resposta do servidor. */
@Component({
  selector: 'prax-dialogo-nova-empresa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, ReactiveFormsModule, DialogoModal],
  templateUrl: './dialogo-nova-empresa.html',
  styleUrl: './dialogo-nova-empresa.scss',
})
export class DialogoNovaEmpresa {
  private readonly fb = inject(FormBuilder);
  private readonly criarEmpresa = inject(CriarEmpresaUseCase);

  readonly criada = output<Empresa>();
  readonly fechar = output<void>();

  protected readonly form = this.fb.nonNullable.group({
    nome: [''],
    cnpj: [''],
  });
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async salvar(): Promise<void> {
    if (this.salvando()) return;
    const dados = this.form.getRawValue();
    const erroLocal = validarNovaEmpresa(dados);
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    try {
      this.criada.emit(await this.criarEmpresa.executar(dados));
    } catch (falha) {
      this.erro.set(this.mensagemDoServidor(falha));
    } finally {
      this.salvando.set(false);
    }
  }

  private mensagemDoServidor(falha: unknown): string {
    const erro = falha as ErroApi | undefined;
    if (erro?.status === 422 && /cnpj/i.test(erro.mensagem ?? '')) {
      return 'CNPJ inválido. Confira os números.';
    }
    return mensagemDaFalha(
      falha,
      'Não deu para salvar a empresa. Tente de novo.',
    );
  }
}
