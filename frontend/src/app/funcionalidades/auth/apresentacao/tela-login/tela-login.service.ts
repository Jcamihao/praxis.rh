import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { EntrarUseCase } from '../../aplicacao/entrar.use-case';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { CODIGO_TESTE_ENCERRADO } from '../../dominio/teste';

/** Estado e fluxo da tela de login: entrar, erro de credencial e bloqueio por excesso de tentativas. */
@Injectable()
export class TelaLoginService implements OnDestroy {
  private readonly entrar = inject(EntrarUseCase);
  private readonly router = inject(Router);
  private readonly zona = inject(NgZone);
  private liberar: ReturnType<typeof setTimeout> | undefined;

  readonly enviando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly bloqueio = signal<string | null>(null);
  readonly testeEncerrado = signal(false);

  async executar(email: string, senha: string): Promise<void> {
    if (this.enviando() || this.bloqueio()) return;
    this.enviando.set(true);
    this.erro.set(null);
    this.testeEncerrado.set(false);
    try {
      await this.entrar.executar(email, senha);
      await this.router.navigate(['/inicio']);
    } catch (falha) {
      this.tratar(falha);
    } finally {
      this.enviando.set(false);
    }
  }

  avisar(mensagem: string): void {
    this.erro.set(mensagem);
  }

  ngOnDestroy(): void {
    clearTimeout(this.liberar);
  }

  private tratar(falha: unknown): void {
    const erro = falha as Partial<ErroApi>;
    if (erro?.status === 402 && erro.codigo === CODIGO_TESTE_ENCERRADO) {
      this.testeEncerrado.set(true);
      return;
    }
    if (erro?.status === 429) {
      const espera = erro.retryAfterSegundos;
      this.bloqueio.set(mensagemDeBloqueio(espera));
      if (espera) {
        // Fora da zona: o relógio de liberação não pode segurar a estabilidade do app.
        this.zona.runOutsideAngular(() => {
          this.liberar = setTimeout(
            () => this.zona.run(() => this.bloqueio.set(null)),
            espera * 1000,
          );
        });
      }
      return;
    }
    this.erro.set(
      erro?.status === 401
        ? 'E-mail ou senha não conferem.'
        : 'Não deu para entrar agora. Tente de novo.',
    );
  }
}

function mensagemDeBloqueio(espera: number | undefined): string {
  if (!espera) return 'Muitas tentativas. Tente mais tarde.';
  if (espera < 60)
    return `Muitas tentativas. Tente de novo em ${espera} segundos.`;
  const minutos = Math.ceil(espera / 60);
  return `Muitas tentativas. Tente de novo em ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}.`;
}
