import { inject, Injectable } from '@angular/core';
import type { ListaChecklists, PassoChecklistDto } from '../dominio/checklist';
import { RepositorioChecklists } from './repositorio-checklists';

@Injectable({ providedIn: 'root' })
export class ListarChecklistsUseCase {
  private readonly repositorio = inject(RepositorioChecklists);

  executar(evento?: 'ADMISSAO'): Promise<ListaChecklists> {
    return this.repositorio.listar(evento);
  }
}

@Injectable({ providedIn: 'root' })
export class MarcarPassoChecklistUseCase {
  private readonly repositorio = inject(RepositorioChecklists);

  executar(
    checklistId: string,
    codigo: string,
    feito: boolean,
  ): Promise<PassoChecklistDto> {
    return this.repositorio.marcarPasso(checklistId, codigo, feito);
  }
}
