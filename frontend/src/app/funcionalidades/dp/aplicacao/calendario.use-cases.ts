import { inject, Injectable } from '@angular/core';
import type {
  EstadoObrigacao,
  LinhaCalendario,
  PainelCalendario,
} from '../dominio/calendario';
import { RepositorioCalendario } from './repositorio-calendario';

@Injectable({ providedIn: 'root' })
export class ObterPainelCalendarioUseCase {
  private readonly repositorio = inject(RepositorioCalendario);

  executar(
    empresaClienteId: string,
    competencia: string,
  ): Promise<PainelCalendario> {
    return this.repositorio.obterPainel(empresaClienteId, competencia);
  }
}

@Injectable({ providedIn: 'root' })
export class DefinirEstadoObrigacaoUseCase {
  private readonly repositorio = inject(RepositorioCalendario);

  executar(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    estado: EstadoObrigacao,
  ): Promise<LinhaCalendario> {
    return this.repositorio.definirEstado(
      empresaClienteId,
      competencia,
      codigo,
      estado,
    );
  }
}

@Injectable({ providedIn: 'root' })
export class DefinirResponsavelObrigacaoUseCase {
  private readonly repositorio = inject(RepositorioCalendario);

  executar(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    responsavelId: string | null,
  ): Promise<LinhaCalendario> {
    return this.repositorio.definirResponsavel(
      empresaClienteId,
      competencia,
      codigo,
      responsavelId,
    );
  }
}
