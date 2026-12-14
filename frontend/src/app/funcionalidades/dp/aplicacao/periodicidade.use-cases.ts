import { inject, Injectable } from '@angular/core';
import type {
  NovoOverridePeriodicidade,
  OverridePeriodicidade,
  PeriodicidadeAplicavel,
} from '../dominio/periodicidade';
import { RepositorioPeriodicidade } from './repositorio-periodicidade';

@Injectable({ providedIn: 'root' })
export class ObterPeriodicidadeAplicavelUseCase {
  private readonly repositorio = inject(RepositorioPeriodicidade);

  executar(empresaClienteId: string): Promise<PeriodicidadeAplicavel> {
    return this.repositorio.aplicavel(empresaClienteId);
  }
}

@Injectable({ providedIn: 'root' })
export class ListarOverridesPeriodicidadeUseCase {
  private readonly repositorio = inject(RepositorioPeriodicidade);

  executar(empresaClienteId?: string): Promise<OverridePeriodicidade[]> {
    return this.repositorio.listarOverrides(empresaClienteId);
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarOverridePeriodicidadeUseCase {
  private readonly repositorio = inject(RepositorioPeriodicidade);

  executar(novo: NovoOverridePeriodicidade): Promise<OverridePeriodicidade> {
    return this.repositorio.registrarOverride(novo);
  }
}
