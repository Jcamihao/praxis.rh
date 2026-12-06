import { inject, Injectable } from '@angular/core';
import type { PeriodoSaldo } from '../dominio/ausencias';
import { RepositorioAusencias } from './repositorio-ausencias';

/** Períodos de férias de uma pessoa, para o diálogo Novo pedido mostrar saldo e regras. */
@Injectable({ providedIn: 'root' })
export class CarregarSaldoFeriasUseCase {
  private readonly repositorio = inject(RepositorioAusencias);

  executar(vinculoId: string): Promise<PeriodoSaldo[]> {
    return this.repositorio.saldoFerias(vinculoId);
  }
}
