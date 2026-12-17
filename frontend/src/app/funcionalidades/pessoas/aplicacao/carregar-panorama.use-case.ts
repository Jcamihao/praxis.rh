import { inject, Injectable } from '@angular/core';
import {
  RepositorioPanorama,
  type DetalheComPanorama,
} from './repositorio-panorama';

@Injectable({ providedIn: 'root' })
export class CarregarPanoramaUseCase {
  private readonly repositorio = inject(RepositorioPanorama);

  executar(pessoaId: string): Promise<DetalheComPanorama> {
    return this.repositorio.obter(pessoaId);
  }
}
