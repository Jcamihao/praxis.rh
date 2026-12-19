import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { SairUseCase } from '../../aplicacao/sair.use-case';
import { TEXTOS_TESTE_ENCERRADO } from '../textos-teste-encerrado';

/** Destino de quem recebe 402 TESTE_ENCERRADO numa chamada. Fora da moldura: não há sessão para usar. */
@Component({
  selector: 'prax-tela-teste-encerrado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-teste-encerrado.html',
  styleUrl: './tela-teste-encerrado.scss',
})
export class TelaTesteEncerrado {
  private readonly sair = inject(SairUseCase);
  private readonly router = inject(Router);
  protected readonly textos = TEXTOS_TESTE_ENCERRADO;
  protected readonly saindo = signal(false);

  protected async sairDoSistema(): Promise<void> {
    if (this.saindo()) return;
    this.saindo.set(true);
    try {
      await this.sair.executar();
    } catch {
      // A sessão já foi limpa pelo caso de uso; o servidor pode recusar o /auth/sair com 402.
    }
    await this.router.navigate(['/login']);
  }
}
