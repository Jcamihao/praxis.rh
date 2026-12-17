import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeFalha } from '../../../../compartilhado/mensagem-erro';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  BaixarHoleritePdfUseCase,
  ObterHoleriteUseCase,
} from '../../aplicacao/folha.use-cases';
import { mensagemDeHolerite } from '../mensagem-folha';
import { ehLiquidoNegativo } from '../../dominio/folha';
import {
  ehPrevia,
  nomeArquivoHolerite,
  rotuloCompetenciaHolerite,
  type Holerite,
  type VerbaHolerite,
} from '../../dominio/holerite';
import { origensDaVerbaNaTela, type OrigemNaTela } from '../../dominio/origens';

/** Holerite (F4): uma linha da competência, com as verbas e o PDF do mesmo holerite. */
@Injectable()
export class TelaFolhaHoleriteService {
  private readonly obter = inject(ObterHoleriteUseCase);
  private readonly baixarPdf = inject(BaixarHoleritePdfUseCase);
  private readonly download = inject(ServicoDownload);
  private readonly sessao = inject(SessaoStore);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly holerite = signal<Holerite | null>(null);
  readonly baixando = signal(false);
  readonly avisoPdf = signal<string | null>(null);

  readonly previa = computed(() => {
    const holerite = this.holerite();
    return holerite !== null && ehPrevia(holerite);
  });
  readonly rotuloCompetencia = computed(() => {
    const holerite = this.holerite();
    return holerite ? rotuloCompetenciaHolerite(holerite.competencia) : '';
  });
  readonly subtitulo = computed(() => {
    const holerite = this.holerite();
    if (!holerite) return '';
    return `${rotuloCompetenciaHolerite(holerite.competencia)} · ${holerite.empresa.nome}`;
  });
  readonly liquidoNegativo = computed(() => {
    const holerite = this.holerite();
    return (
      holerite !== null &&
      ehLiquidoNegativo({ liquido: holerite.resumo.liquido })
    );
  });

  private linhaId = '';

  preparar(linhaId: string): void {
    this.linhaId = linhaId;
  }

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.holerite.set(await this.obter.executar(this.linhaId));
    } catch (falha) {
      this.erro.set(
        mensagemDeHolerite(falha, 'Não foi possível carregar o holerite.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  /** "De onde vem" de uma verba do holerite. Holerite antigo sem origens: lista vazia. */
  origensDaVerba(verba: VerbaHolerite): OrigemNaTela[] {
    return origensDaVerbaNaTela(verba.origens, this.sessao.temModulo('DP'));
  }

  async baixarPdfDoHolerite(): Promise<void> {
    const holerite = this.holerite();
    if (!holerite) return;
    this.baixando.set(true);
    this.avisoPdf.set(null);
    try {
      const pdf = await this.baixarPdf.executar(this.linhaId);
      this.download.salvar(pdf, nomeArquivoHolerite(holerite, this.linhaId));
    } catch (falha) {
      this.avisoPdf.set(
        mensagemDeFalha(falha, 'Não foi possível baixar o PDF do holerite.'),
      );
    } finally {
      this.baixando.set(false);
    }
  }
}
