import { inject, Injectable } from '@angular/core';
import type { ArquivoExportado } from './repositorio-admissoes';
import { RepositorioAdmissoes } from './repositorio-admissoes';

@Injectable({ providedIn: 'root' })
export class ExportarAdmissaoUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  executar(id: string): Promise<ArquivoExportado> {
    return this.repositorio.exportar(id);
  }
}
