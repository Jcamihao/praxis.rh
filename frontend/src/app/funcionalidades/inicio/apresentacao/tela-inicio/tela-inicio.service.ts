import { inject, Injectable, signal } from '@angular/core';
import { CarregarInicioUseCase } from '../../aplicacao/carregar-inicio.use-case';
import type { Inicio } from '../../dominio/inicio';
import { dataPorExtenso, saudacao } from '../../dominio/saudacao';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';

/** Estado da tela Início: carrega /inicio e monta a saudação com a hora de São Paulo. */
@Injectable()
export class TelaInicioService {
  private readonly carregar = inject(CarregarInicioUseCase);
  private ultima = 0;
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly dados = signal<Inicio | null>(null);
  readonly saudacao = signal('');
  readonly dataExtenso = signal('');

  async atualizar(): Promise<void> {
    const agora = new Date();
    this.saudacao.set(saudacao(agora));
    this.dataExtenso.set(dataPorExtenso(agora));
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const dados = await this.carregar.executar();
      if (requisicao === this.ultima) this.dados.set(dados);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(falha, 'Não foi possível carregar o início.'),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }
}
