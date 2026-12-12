import { inject, Injectable } from '@angular/core';
import type {
  ArquivosExportacao,
  CorpoExportacao,
} from '../dominio/exportacao';
import { RepositorioExportacaoFolha } from './repositorio-exportacao-folha';

@Injectable({ providedIn: 'root' })
export class ExportarFolhaUseCase {
  private readonly repositorio = inject(RepositorioExportacaoFolha);

  executar(corpo: CorpoExportacao): Promise<ArquivosExportacao> {
    return this.repositorio.exportar(corpo);
  }
}
