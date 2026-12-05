import { inject, Injectable } from '@angular/core';
import type { AcaoDecisao, AusenciaDto } from '../dominio/ausencias';
import { RepositorioAusencias } from './repositorio-ausencias';

/** Aceitar, recusar ou desfazer uma decisão de pedido de ausência. */
@Injectable({ providedIn: 'root' })
export class DecidirPedidoUseCase {
  private readonly repositorio = inject(RepositorioAusencias);

  executar(id: string, acao: AcaoDecisao): Promise<AusenciaDto> {
    return this.repositorio.decidir(id, acao);
  }
}
