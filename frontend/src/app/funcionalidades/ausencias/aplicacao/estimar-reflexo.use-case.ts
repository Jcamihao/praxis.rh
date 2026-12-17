import { inject, Injectable } from '@angular/core';
import type { RespostaReflexo } from '../dominio/reflexo';
import { RepositorioReflexo } from './repositorio-reflexo';

/** Estima o reflexo de um pedido pendente na folha. Não grava nada. */
@Injectable()
export class EstimarReflexoUseCase {
  private readonly repositorio = inject(RepositorioReflexo);

  executar(pedidoId: string): Promise<RespostaReflexo> {
    return this.repositorio.estimar(pedidoId);
  }
}
