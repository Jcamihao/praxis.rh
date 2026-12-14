import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioChecklists } from '../aplicacao/repositorio-checklists';
import type { ListaChecklists, PassoChecklistDto } from '../dominio/checklist';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP dos checklists de admissão. */
@Injectable()
export class RepositorioChecklistsHttp extends RepositorioChecklists {
  private readonly http = inject(HttpClient);

  listar(evento?: 'ADMISSAO'): Promise<ListaChecklists> {
    return firstValueFrom(
      this.http.get<ListaChecklists>('/dp/checklists', {
        params: paramsDe({ evento }),
      }),
    );
  }

  marcarPasso(
    checklistId: string,
    codigo: string,
    feito: boolean,
  ): Promise<PassoChecklistDto> {
    return firstValueFrom(
      this.http.patch<PassoChecklistDto>(
        `/dp/checklists/${checklistId}/passos/${codigo}`,
        { feito },
      ),
    );
  }
}
