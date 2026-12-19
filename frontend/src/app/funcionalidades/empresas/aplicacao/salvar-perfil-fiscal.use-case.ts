import { inject, Injectable } from '@angular/core';
import type {
  CorpoPerfilContabil,
  PerfilContabil,
} from '../dominio/perfil-fiscal';
import { RepositorioPerfilFiscal } from './repositorio-perfil-fiscal';

@Injectable({ providedIn: 'root' })
export class SalvarPerfilFiscalUseCase {
  private readonly repositorio = inject(RepositorioPerfilFiscal);

  executar(id: string, corpo: CorpoPerfilContabil): Promise<PerfilContabil> {
    return this.repositorio.salvar(id, corpo);
  }
}
