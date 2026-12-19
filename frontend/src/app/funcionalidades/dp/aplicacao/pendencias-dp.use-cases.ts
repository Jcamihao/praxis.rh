import { inject, Injectable } from '@angular/core';
import type {
  EstadoPendencia,
  ListaSugerida,
  ReciboAceitePendencia,
  ReciboDispensaPendencia,
} from '../dominio/pendencia';
import { RepositorioPendenciasDp } from './repositorio-pendencias-dp';

@Injectable({ providedIn: 'root' })
export class ListarPendenciasDpUseCase {
  private readonly repositorio = inject(RepositorioPendenciasDp);

  executar(estado: EstadoPendencia): Promise<ListaSugerida> {
    return this.repositorio.listar(estado);
  }
}

@Injectable({ providedIn: 'root' })
export class AceitarPendenciaDpUseCase {
  private readonly repositorio = inject(RepositorioPendenciasDp);

  executar(id: string): Promise<ReciboAceitePendencia> {
    return this.repositorio.aceitar(id);
  }
}

@Injectable({ providedIn: 'root' })
export class DispensarPendenciaDpUseCase {
  private readonly repositorio = inject(RepositorioPendenciasDp);

  executar(id: string): Promise<ReciboDispensaPendencia> {
    return this.repositorio.dispensar(id);
  }
}
