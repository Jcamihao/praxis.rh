import { inject, Injectable } from '@angular/core';
import type {
  ParcelaDecimo,
  ParcelasDecimo,
  ProgressaoDecimo,
  ReciboParcelaDecimo,
} from '../dominio/decimo-terceiro';
import { RepositorioDecimoFolha } from './repositorio-decimo-folha';

@Injectable({ providedIn: 'root' })
export class ProgressaoDecimoUseCase {
  private readonly repositorio = inject(RepositorioDecimoFolha);

  executar(empresaClienteId: string, ano: number): Promise<ProgressaoDecimo> {
    return this.repositorio.progressao(empresaClienteId, ano);
  }
}

@Injectable({ providedIn: 'root' })
export class ParcelasDecimoUseCase {
  private readonly repositorio = inject(RepositorioDecimoFolha);

  executar(empresaClienteId: string, ano: number): Promise<ParcelasDecimo> {
    return this.repositorio.parcelas(empresaClienteId, ano);
  }
}

@Injectable({ providedIn: 'root' })
export class LancarParcelaDecimoUseCase {
  private readonly repositorio = inject(RepositorioDecimoFolha);

  executar(
    vinculoId: string,
    ano: number,
    parcela: ParcelaDecimo,
  ): Promise<ReciboParcelaDecimo> {
    return this.repositorio.lancarParcela(vinculoId, ano, parcela);
  }
}
