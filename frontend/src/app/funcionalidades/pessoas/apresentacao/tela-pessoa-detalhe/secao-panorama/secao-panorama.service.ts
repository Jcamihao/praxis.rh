import { inject, Injectable, signal } from '@angular/core';
import { isoParaBr } from '../../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../../compartilhado/mensagem-erro';
import { CarregarPanoramaUseCase } from '../../../aplicacao/carregar-panorama.use-case';
import { montarCartoes, type CartaoPanorama } from '../../../dominio/panorama';
import { TelaPessoaDetalheService } from '../tela-pessoa-detalhe.service';

/** Estado da aba Panorama: só leitura, um cartão por vínculo. */
@Injectable()
export class SecaoPanoramaService {
  private readonly carregar = inject(CarregarPanoramaUseCase);
  private readonly pessoa = inject(TelaPessoaDetalheService);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly dataBr = signal('');
  readonly cartoes = signal<CartaoPanorama[]>([]);

  async iniciar(pessoaId: string): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const detalhe = await this.carregar.executar(pessoaId);
      this.dataBr.set(isoParaBr(detalhe.panorama.data));
      this.cartoes.set(
        montarCartoes(detalhe, (id) => this.pessoa.nomeEmpresa()(id)),
      );
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(
          falha,
          'Não deu para carregar o panorama. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }
}
