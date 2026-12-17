import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TokenDoLink } from '../../../candidato/aplicacao/token-do-link';
import { AceitarConviteUseCase } from '../../aplicacao/aceitar-convite.use-case';
import {
  TAMANHO_SENHA_MINIMO,
  temErroSenha,
  validarDefinicaoSenha,
  type ErrosDefinirSenha,
} from '../../dominio/senha';
import {
  MENSAGEM_CONVITE_INVALIDO,
  mensagemDeAceite,
} from '../mensagens-convite';

/** Definir senha pelo convite. Fora da moldura e sem sessão; o token fica só na memória. */
@Component({
  selector: 'prax-tela-convite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './tela-convite.html',
  styleUrl: './tela-convite.scss',
})
export class TelaConvite {
  private readonly aceitar = inject(AceitarConviteUseCase);
  private readonly token = inject(TokenDoLink);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    senha: [''],
    confirmacao: [''],
  });
  protected readonly senha = toSignal(this.form.controls.senha.valueChanges, {
    initialValue: '',
  });
  protected readonly atendeTamanho = computed(
    () => (this.senha() ?? '').length >= TAMANHO_SENHA_MINIMO,
  );
  protected readonly requisitoMinimo = TAMANHO_SENHA_MINIMO;
  protected readonly enviando = signal(false);
  protected readonly concluido = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly erros = signal<ErrosDefinirSenha>({});

  async definir(): Promise<void> {
    if (this.enviando() || this.concluido()) return;
    const { senha, confirmacao } = this.form.getRawValue();
    const erros = validarDefinicaoSenha(senha, confirmacao);
    this.erros.set(erros);
    if (temErroSenha(erros)) return;
    const token = this.token.obter();
    if (!token) {
      this.erro.set(MENSAGEM_CONVITE_INVALIDO);
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      await this.aceitar.executar(token, senha);
      this.token.limpar();
      this.form.reset();
      this.concluido.set(true);
    } catch (falha) {
      this.erro.set(mensagemDeAceite(falha));
    } finally {
      this.enviando.set(false);
    }
  }
}
