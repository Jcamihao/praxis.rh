import { inject, Injectable } from '@angular/core';
import type {
  CorpoGravarMestre,
  MestreFolha,
  MestreGerado,
} from '../dominio/mestre-folha';
import { RepositorioMestreFolha } from './repositorio-mestre-folha';

@Injectable({ providedIn: 'root' })
export class ObterMestreFolhaUseCase {
  private readonly repositorio = inject(RepositorioMestreFolha);

  executar(vinculoId: string): Promise<MestreFolha | null> {
    return this.repositorio.obter(vinculoId);
  }
}

@Injectable({ providedIn: 'root' })
export class GravarMestreFolhaUseCase {
  private readonly repositorio = inject(RepositorioMestreFolha);

  executar(vinculoId: string, corpo: CorpoGravarMestre): Promise<MestreFolha> {
    return this.repositorio.gravar(vinculoId, corpo);
  }
}

@Injectable({ providedIn: 'root' })
export class GerarMestreFolhaUseCase {
  private readonly repositorio = inject(RepositorioMestreFolha);

  executar(vinculoId: string, cbo: string): Promise<MestreGerado> {
    return this.repositorio.gerar(vinculoId, cbo);
  }
}
