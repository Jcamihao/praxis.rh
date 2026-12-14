import { inject, Injectable, signal } from '@angular/core';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../compartilhado/mensagem-erro';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from '../aplicacao/checklists.use-cases';
import {
  chaveDoPasso,
  substituirPasso,
  type ChecklistDto,
} from '../dominio/checklist';
import { avisoDeFalhaGravacao } from './aviso-modal-dp';

export type AvisoPasso = { texto: string; desconhecido: boolean };

const FALHA_CARREGAR = 'Não foi possível carregar os checklists.';
const FALHA_MARCAR = 'Não deu para salvar o passo. Tente de novo.';
const PASSO_FEITO = 'Passo marcado como feito.';
const PASSO_DESFEITO = 'Passo desfeito.';
const CONFLITO = 409;

/**
 * Lista e marcação de passos de checklist, comum à tela DP6 e ao cartão do Detalhe da admissão.
 * O recibo do servidor entra na lista; a confirmação não depende de recarregar.
 */
@Injectable()
export class FluxoChecklists {
  private readonly listar = inject(ListarChecklistsUseCase);
  private readonly marcarPasso = inject(MarcarPassoChecklistUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly checklists = signal<ChecklistDto[]>([]);
  readonly ilegiveis = signal(0);
  /** Chave (checklist:código) do passo gravando agora, ou null. */
  readonly ocupado = signal<string | null>(null);
  readonly confirmacao = signal<string | null>(null);
  readonly aviso = signal<AvisoPasso | null>(null);

  async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      await this.ler();
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  async marcar(
    checklistId: string,
    codigo: string,
    feito: boolean,
  ): Promise<void> {
    if (this.ocupado() !== null) return;
    this.ocupado.set(chaveDoPasso(checklistId, codigo));
    this.aviso.set(null);
    this.confirmacao.set(null);
    try {
      const recibo = await this.marcarPasso.executar(
        checklistId,
        codigo,
        feito,
      );
      this.checklists.update((atual) =>
        substituirPasso(atual, checklistId, recibo),
      );
      this.confirmacao.set(feito ? PASSO_FEITO : PASSO_DESFEITO);
    } catch (falha) {
      const aviso = avisoDeFalhaGravacao(falha, FALHA_MARCAR);
      this.aviso.set({ texto: aviso.titulo, desconhecido: aviso.desconhecido });
      const conflito = (falha as Partial<ErroApi> | null)?.status === CONFLITO;
      if (aviso.desconhecido || conflito) void this.atualizarSilencioso();
    } finally {
      this.ocupado.set(null);
    }
  }

  private async ler(): Promise<void> {
    const lista = await this.listar.executar('ADMISSAO');
    this.checklists.set(lista.itens);
    this.ilegiveis.set(lista.ilegiveis);
  }

  /** Releitura silenciosa: falha aqui não vira erro de tela. */
  private async atualizarSilencioso(): Promise<void> {
    try {
      await this.ler();
    } catch {
      // a lista que a tela já mostra continua valendo
    }
  }
}
