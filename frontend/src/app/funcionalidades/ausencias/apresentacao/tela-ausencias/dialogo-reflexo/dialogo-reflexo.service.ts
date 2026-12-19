import { computed, inject, Injectable, signal } from '@angular/core';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../../../compartilhado/mensagem-erro';
import { EstimarReflexoUseCase } from '../../../aplicacao/estimar-reflexo.use-case';
import {
  classificarFalhaReflexo,
  diasAfetadosTexto,
  formatarDeltaReais,
  mesPorExtenso,
  type FalhaReflexo,
  type RespostaReflexo,
} from '../../../dominio/reflexo';

export type LinhaReflexo = {
  competencia: string;
  dias: string;
  dsr: string;
  vt: string;
  inss: string;
};

/** Estado do painel "Reflexo na folha". Só leitura: nenhum valor absoluto (salário, base) entra aqui. */
@Injectable()
export class DialogoReflexoService {
  private readonly estimar = inject(EstimarReflexoUseCase);

  readonly carregando = signal(true);
  readonly resposta = signal<RespostaReflexo | null>(null);
  readonly falha = signal<FalhaReflexo | null>(null);
  readonly textoFalha = signal('');

  readonly linhas = computed<LinhaReflexo[]>(() =>
    (this.resposta()?.competencias ?? []).map((c) => ({
      competencia: mesPorExtenso(c.ano, c.mes),
      dias: diasAfetadosTexto(c.diasAfetados),
      dsr: formatarDeltaReais(c.deltaDsrCentavos),
      vt: formatarDeltaReais(c.deltaVtCentavos),
      inss: formatarDeltaReais(c.deltaInssCentavos),
    })),
  );

  readonly avisos = computed(() => this.resposta()?.avisos ?? []);

  async carregar(pedidoId: string): Promise<void> {
    this.carregando.set(true);
    this.falha.set(null);
    this.resposta.set(null);
    try {
      this.resposta.set(await this.estimar.executar(pedidoId));
    } catch (falhaBruta) {
      const erro = falhaBruta as Partial<ErroApi> | null;
      const tipo = classificarFalhaReflexo(
        erro?.status ?? 0,
        erro?.mensagem ?? '',
      );
      this.falha.set(tipo);
      this.textoFalha.set(
        tipo.tipo === 'limite' ? mensagemDeErro(falhaBruta, '') : '',
      );
    } finally {
      this.carregando.set(false);
    }
  }
}
