import { inject, Injectable } from '@angular/core';
import type { Batidas, MarcacaoPonto } from '../dominio/ponto';
import { RepositorioPonto } from './repositorio-ponto';

/** Lembrar a pendência: só registra (sem envio de aviso; o contrato não tem canal). Idempotente. */
@Injectable({ providedIn: 'root' })
export class LembrarPendenciaPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(vinculoId: string, dia: string): Promise<void> {
    return this.repositorio.lembrar(vinculoId, dia);
  }
}

/** Ajustar: grava as quatro batidas do dia como AJUSTADA (cria ou substitui). */
@Injectable({ providedIn: 'root' })
export class GravarMarcacaoPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(
    vinculoId: string,
    dia: string,
    batidas: Batidas & { observacao?: string },
  ): Promise<MarcacaoPonto> {
    return this.repositorio.gravarMarcacao(vinculoId, dia, {
      ...batidas,
      ajustada: true,
    });
  }
}

/** Desfazer: apaga a marcação do dia (idempotente) e a pendência volta. */
@Injectable({ providedIn: 'root' })
export class DesfazerMarcacaoPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(vinculoId: string, dia: string): Promise<void> {
    return this.repositorio.desfazerMarcacao(vinculoId, dia);
  }
}
