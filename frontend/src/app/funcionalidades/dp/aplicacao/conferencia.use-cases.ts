import { inject, Injectable } from '@angular/core';
import type {
  Conferencia,
  IndicadorMes,
  SerieIndicadores,
} from '../dominio/conferencia';
import { RepositorioConferencia } from './repositorio-conferencia';

@Injectable({ providedIn: 'root' })
export class ObterConferenciaUseCase {
  private readonly repositorio = inject(RepositorioConferencia);

  executar(
    empresaClienteId: string,
    competencia: string,
  ): Promise<Conferencia> {
    return this.repositorio.obterConferencia(empresaClienteId, competencia);
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarConferenciaUseCase {
  private readonly repositorio = inject(RepositorioConferencia);

  executar(
    empresaClienteId: string,
    competencia: string,
  ): Promise<IndicadorMes> {
    return this.repositorio.registrar(empresaClienteId, competencia);
  }
}

@Injectable({ providedIn: 'root' })
export class ListarIndicadoresUseCase {
  private readonly repositorio = inject(RepositorioConferencia);

  executar(
    empresaClienteId: string,
    meses?: number,
  ): Promise<SerieIndicadores> {
    return this.repositorio.listarIndicadores(empresaClienteId, meses);
  }
}
