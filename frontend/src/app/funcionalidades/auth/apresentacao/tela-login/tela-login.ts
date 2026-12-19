import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TelaLoginService } from './tela-login.service';
import { TEXTOS_TESTE_ENCERRADO } from '../textos-teste-encerrado';

/** Tela de login (Painel do design): uma mensagem só, sem dizer qual campo errou. */
@Component({
  selector: 'prax-tela-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  providers: [TelaLoginService],
  templateUrl: './tela-login.html',
  styleUrl: './tela-login.scss',
})
export class TelaLogin {
  private readonly servico = inject(TelaLoginService);
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required],
  });
  protected readonly enviando = this.servico.enviando;
  protected readonly erro = this.servico.erro;
  protected readonly bloqueio = this.servico.bloqueio;
  protected readonly testeEncerrado = this.servico.testeEncerrado;
  protected readonly textosTeste = TEXTOS_TESTE_ENCERRADO;
  /** A sessão acabou e o interceptor mandou para cá com ?sessao=vencida. */
  protected readonly sessaoVencida =
    inject(ActivatedRoute).snapshot.queryParamMap.get('sessao') === 'vencida';

  protected async enviar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.servico.avisar('Preencha e-mail e senha.');
      return;
    }
    const { email, senha } = this.form.getRawValue();
    await this.servico.executar(email, senha);
  }
}
