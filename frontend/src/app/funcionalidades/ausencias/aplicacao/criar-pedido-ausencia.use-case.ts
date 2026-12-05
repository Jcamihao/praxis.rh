import { inject, Injectable } from '@angular/core';
import type { AusenciaDto, NovoPedido } from '../dominio/ausencias';
import { RepositorioAusencias } from './repositorio-ausencias';

/** Cria pedido de ausência feito pela equipe do escritório (o colaborador não tem login). */
@Injectable({ providedIn: 'root' })
export class CriarPedidoAusenciaUseCase {
  private readonly repositorio = inject(RepositorioAusencias);

  executar(pedido: NovoPedido): Promise<AusenciaDto> {
    return this.repositorio.criarPedido(pedido);
  }
}
