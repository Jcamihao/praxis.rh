import { inject, Injectable } from '@angular/core';
import type {
  AlteracaoHistorico,
  EstabilidadeVinculo,
  ExcecaoVinculo,
  ValoresNaData,
} from '../dominio/vinculos-leitura';
import { RepositorioVinculos } from './repositorio-vinculos';

@Injectable({ providedIn: 'root' })
export class HistoricoVinculoUseCase {
  private readonly repositorio = inject(RepositorioVinculos);

  executar(vinculoId: string): Promise<AlteracaoHistorico[]> {
    return this.repositorio.historico(vinculoId);
  }
}

@Injectable({ providedIn: 'root' })
export class EstabilidadeVinculoUseCase {
  private readonly repositorio = inject(RepositorioVinculos);

  executar(vinculoId: string): Promise<EstabilidadeVinculo> {
    return this.repositorio.estabilidade(vinculoId);
  }
}

@Injectable({ providedIn: 'root' })
export class ExcecoesVinculoUseCase {
  private readonly repositorio = inject(RepositorioVinculos);

  executar(vinculoId: string): Promise<ExcecaoVinculo[]> {
    return this.repositorio.excecoes(vinculoId);
  }
}

@Injectable({ providedIn: 'root' })
export class ValoresNaDataUseCase {
  private readonly repositorio = inject(RepositorioVinculos);

  executar(vinculoId: string, dataIso: string): Promise<ValoresNaData> {
    return this.repositorio.naData(vinculoId, dataIso);
  }
}
