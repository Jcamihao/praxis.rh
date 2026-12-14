import { inject, Injectable } from '@angular/core';
import type {
  CatDto,
  EstadoCatFiltro,
  ListaCats,
  NovaCat,
} from '../dominio/cat';
import { RepositorioCats } from './repositorio-cats';

@Injectable({ providedIn: 'root' })
export class ListarCatsUseCase {
  private readonly repositorio = inject(RepositorioCats);

  executar(estado?: EstadoCatFiltro): Promise<ListaCats> {
    return this.repositorio.listar(estado);
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarCatUseCase {
  private readonly repositorio = inject(RepositorioCats);

  executar(nova: NovaCat): Promise<CatDto> {
    return this.repositorio.registrar(nova);
  }
}

@Injectable({ providedIn: 'root' })
export class EnviarCatUseCase {
  private readonly repositorio = inject(RepositorioCats);

  executar(id: string): Promise<CatDto> {
    return this.repositorio.enviar(id);
  }
}
