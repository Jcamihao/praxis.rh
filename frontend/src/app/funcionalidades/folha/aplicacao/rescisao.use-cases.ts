import { inject, Injectable } from '@angular/core';
import type {
  CorpoRescisao,
  ReciboRescisao,
  ResultadoRescisao,
} from '../dominio/rescisao';
import { RepositorioRescisaoFolha } from './repositorio-rescisao-folha';

@Injectable({ providedIn: 'root' })
export class SimularRescisaoUseCase {
  private readonly repositorio = inject(RepositorioRescisaoFolha);

  executar(corpo: CorpoRescisao): Promise<ResultadoRescisao> {
    return this.repositorio.simular(corpo);
  }
}

@Injectable({ providedIn: 'root' })
export class GravarRescisaoUseCase {
  private readonly repositorio = inject(RepositorioRescisaoFolha);

  executar(corpo: CorpoRescisao): Promise<ReciboRescisao> {
    return this.repositorio.gravar(corpo);
  }
}
