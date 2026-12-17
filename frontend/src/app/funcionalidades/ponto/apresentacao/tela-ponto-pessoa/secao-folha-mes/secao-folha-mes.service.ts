import { computed, inject, Injectable, signal } from '@angular/core';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import { SessaoStore } from '../../../../auth/aplicacao/sessao.store';
import { mensagemDeErro } from '../../../../../compartilhado/mensagem-erro';
import {
  CarregarVisaoFolhaUseCase,
  type LeituraFolhaMes,
} from '../../../aplicacao/carregar-visao-folha.use-case';
import {
  linhasDaFolha,
  MENSAGEM_SEM_REGISTRO_NO_PERIODO,
  opcoesDeMesFolha,
  textoParametrosFolha,
} from '../../../dominio/folha-ponto';

/** Estado da seção "Como a folha vê este mês" (só com o módulo FOLHA ligado). */
@Injectable()
export class SecaoFolhaMesService {
  private readonly carregar = inject(CarregarVisaoFolhaUseCase);
  /** Módulo FOLHA desligado: a seção não aparece e nenhuma leitura é feita. */
  readonly comFolha = inject(SessaoStore).temModulo('FOLHA');
  private vinculoId = '';
  private ultima = 0;

  readonly mes = signal('');
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  /** A folha ainda não consolidou este mês para o vínculo (404 com a mensagem do contrato). */
  readonly semLeitura = signal(false);
  readonly leitura = signal<LeituraFolhaMes | null>(null);

  readonly opcoesMes = computed(() => opcoesDeMesFolha(this.mes()));
  readonly linhas = computed(() => {
    const leitura = this.leitura();
    return leitura
      ? linhasDaFolha(leitura.visao.snapshot, leitura.pontoMes)
      : [];
  });
  readonly ajusteTardio = computed(
    () => (this.leitura()?.visao.snapshot.ajustesTardios ?? 0) > 0,
  );
  readonly diasComHe = computed(
    () => this.leitura()?.visao.snapshot.diasComHe ?? [],
  );
  readonly textoParametros = computed(() => {
    const leitura = this.leitura();
    return leitura ? textoParametrosFolha(leitura.visao.parametros) : '';
  });

  iniciar(vinculoId: string, mes: string): Promise<void> {
    this.vinculoId = vinculoId;
    this.mes.set(mes);
    return this.atualizar();
  }

  escolherMes(mes: string): Promise<void> {
    this.mes.set(mes);
    return this.atualizar();
  }

  async atualizar(): Promise<void> {
    if (!this.comFolha) return;
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    this.semLeitura.set(false);
    this.leitura.set(null);
    try {
      const leitura = await this.carregar.executar(this.vinculoId, this.mes());
      if (requisicao === this.ultima) this.leitura.set(leitura);
    } catch (falha) {
      if (requisicao !== this.ultima) return;
      const erro = falha as Partial<ErroApi> | null;
      if (
        erro?.status === 404 &&
        erro.mensagem === MENSAGEM_SEM_REGISTRO_NO_PERIODO
      ) {
        this.semLeitura.set(true);
      } else if (erro?.status === 403) {
        this.erro.set('Só administradores.');
      } else {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar a leitura da folha. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }
}
