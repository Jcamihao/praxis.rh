import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { EntrarUseCase } from '../../aplicacao/entrar.use-case';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Tela de login (TELAS-R1 §1.1): uma mensagem só, sem dizer qual campo errou. */
@Component({
  selector: 'prax-tela-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, ReactiveFormsModule],
  templateUrl: './tela-login.html',
  styleUrl: './tela-login.scss',
})
export class TelaLogin {
  private readonly entrar = inject(EntrarUseCase);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async enviar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erro.set('Preencha e-mail e senha.');
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      const { email, senha } = this.form.getRawValue();
      await this.entrar.executar(email, senha);
      // A rota interna de destino chega na Task 5; por ora o painel raiz.
      await this.router.navigate(['/']);
    } catch (falha) {
      this.erro.set(mensagemDeLogin(falha));
    } finally {
      this.enviando.set(false);
    }
  }
}

function mensagemDeLogin(falha: unknown): string {
  const erro = falha as Partial<ErroApi>;
  if (erro?.status === 429) {
    const espera = erro.retryAfterSegundos;
    return espera
      ? `Muitas tentativas. Tente de novo em ${espera} segundos.`
      : 'Muitas tentativas. Tente mais tarde.';
  }
  if (erro?.status === 401)
    return 'E-mail ou senha não conferem. Tente de novo.';
  return 'Não deu para entrar agora. Tente de novo.';
}
