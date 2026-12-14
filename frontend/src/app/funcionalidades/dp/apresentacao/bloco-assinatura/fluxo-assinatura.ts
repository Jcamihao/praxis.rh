import { signal } from '@angular/core';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import type { AssinaturaDto } from '../../dominio/assinatura';
import {
  MENSAGEM_SERVIDOR_ASO_CORRIGIDO,
  MENSAGEM_SERVIDOR_CONTEUDO_MUDOU,
  MENSAGEM_SERVIDOR_JA_ASSINADO,
  traduzirMensagemDp,
} from '../../dominio/mensagens-erro-dp';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';

/** O que o fluxo precisa da tela dona do conteúdo (ASO agora, PGR na fatia 4). */
export type AcoesFluxoAssinatura = {
  /** Hash do conteúdo que a pessoa está vendo; null enquanto o estado não carregou. */
  hashVisto: () => string | null;
  assinar: (hashConteudo: string) => Promise<AssinaturaDto>;
  /** Coloca o recibo da assinatura na tela, sem nova leitura. */
  aplicarRecibo: (hashConteudo: string, recibo: AssinaturaDto) => void;
  /** Lê de novo conteúdo e assinatura; false se não conseguiu. */
  recarregar: () => Promise<boolean>;
};

export type TextosFluxoAssinatura = { sucesso: string; falha: string };

export const TITULO_CONTEUDO_MUDOU = 'Conteúdo mudou desde a leitura.';
export const DETALHE_CONTEUDO_MUDOU =
  'O resumo acima foi atualizado. Confira antes de assinar.';
export const DETALHE_RESUMO_NAO_ATUALIZADO =
  'Não deu para atualizar o resumo. Feche esta janela e abra de novo.';

const JA_RESOLVIDO = new Set([
  MENSAGEM_SERVIDOR_JA_ASSINADO,
  MENSAGEM_SERVIDOR_ASO_CORRIGIDO,
]);

/**
 * Passos do modal de conferência: envia o hash que a pessoa viu, nunca reenvia sozinho.
 * Conteúdo mudou: recarrega e volta ao resumo novo. Já assinado: recarrega e fecha.
 * Rede ou 5xx: resultado desconhecido, a pessoa confere a tela.
 */
export class FluxoAssinatura {
  readonly modalAberto = signal(false);
  readonly assinando = signal(false);
  readonly aviso = signal<AvisoModalDp | null>(null);
  /** Depois de um "conteúdo mudou", o botão passa a assinar a versão atual. */
  readonly versaoAtualizada = signal(false);
  readonly mensagem = signal<string | null>(null);

  constructor(
    private readonly acoes: AcoesFluxoAssinatura,
    private readonly textos: TextosFluxoAssinatura,
  ) {}

  abrir(): void {
    this.aviso.set(null);
    this.versaoAtualizada.set(false);
    this.mensagem.set(null);
    this.modalAberto.set(true);
  }

  /** Fechar depois de resultado desconhecido relê o estado: a assinatura pode ter sido gravada. */
  async fechar(): Promise<void> {
    if (this.assinando()) return;
    const desconhecido = this.aviso()?.desconhecido === true;
    this.modalAberto.set(false);
    if (desconhecido) await this.acoes.recarregar();
  }

  async confirmar(): Promise<void> {
    const hash = this.acoes.hashVisto();
    if (!hash || this.assinando()) return;
    this.assinando.set(true);
    this.aviso.set(null);
    try {
      const recibo = await this.acoes.assinar(hash);
      this.acoes.aplicarRecibo(hash, recibo);
      this.modalAberto.set(false);
      this.mensagem.set(this.textos.sucesso);
    } catch (falha) {
      await this.tratarFalha(falha);
    } finally {
      this.assinando.set(false);
    }
  }

  private async tratarFalha(falha: unknown): Promise<void> {
    const erro = falha as Partial<ErroApi> | null;
    const conflito = erro?.status === 409 ? (erro.mensagem ?? '') : '';
    if (conflito === MENSAGEM_SERVIDOR_CONTEUDO_MUDOU) {
      await this.conteudoMudou();
    } else if (JA_RESOLVIDO.has(conflito)) {
      await this.acoes.recarregar();
      this.modalAberto.set(false);
      this.mensagem.set(traduzirMensagemDp(conflito) ?? this.textos.falha);
    } else {
      this.aviso.set(avisoDeFalhaGravacao(falha, this.textos.falha));
    }
  }

  private async conteudoMudou(): Promise<void> {
    const atualizou = await this.acoes.recarregar();
    this.versaoAtualizada.set(atualizou);
    this.aviso.set({
      titulo: TITULO_CONTEUDO_MUDOU,
      detalhe: atualizou
        ? DETALHE_CONTEUDO_MUDOU
        : DETALHE_RESUMO_NAO_ATUALIZADO,
      desconhecido: false,
    });
  }
}
