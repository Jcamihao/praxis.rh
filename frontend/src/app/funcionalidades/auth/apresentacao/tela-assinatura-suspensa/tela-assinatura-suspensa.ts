import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { SairUseCase } from '../../aplicacao/sair.use-case';
import { lerDadosSuspensao } from '../../dominio/assinatura';
import { TEXTOS_TESTE_ENCERRADO } from '../textos-teste-encerrado';
import { TEXTOS_ACAO_SUSPENSAO, textosDaSuspensao } from '../textos-assinatura';

/** Destino de conta atrasada ou cancelada. Fora da moldura; sem consulta à API, para servir também ao recarregar. */
@Component({
  selector: 'prax-tela-assinatura-suspensa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-assinatura-suspensa.html',
  styleUrl: './tela-assinatura-suspensa.scss',
})
export class TelaAssinaturaSuspensa {
  private readonly sair = inject(SairUseCase);
  private readonly router = inject(Router);
  private readonly dados = lerDadosSuspensao(history.state);
  protected readonly textos = textosDaSuspensao(this.dados.codigo);
  protected readonly textosAcao = TEXTOS_ACAO_SUSPENSAO;
  protected readonly contato = TEXTOS_TESTE_ENCERRADO.contato;
  protected readonly urlPagamento = this.dados.urlPagamento;
  protected readonly saindo = signal(false);

  protected async sairDoSistema(): Promise<void> {
    if (this.saindo()) return;
    this.saindo.set(true);
    try {
      await this.sair.executar();
    } catch {
      // A sessão já foi limpa pelo caso de uso; o servidor pode recusar o /auth/sair.
    }
    await this.router.navigate(['/login']);
  }
}
