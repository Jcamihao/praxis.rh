import { inject, Injectable } from '@angular/core';
import type {
  DetalheDesligamento,
  EstadoDesligamento,
  MotivoDesligamento,
  PainelDesligamentos,
  ProcessoDesligamento,
} from '../dominio/desligamento';
import {
  RepositorioDesligamentos,
  type ArquivoDossie,
} from './repositorio-desligamentos';

@Injectable({ providedIn: 'root' })
export class ListarDesligamentosUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(empresaClienteId: string): Promise<PainelDesligamentos> {
    return this.repositorio.listarPainel(empresaClienteId);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterDesligamentoUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(vinculoId: string): Promise<DetalheDesligamento> {
    return this.repositorio.obterDetalhe(vinculoId);
  }
}

@Injectable({ providedIn: 'root' })
export class DefinirMotivoDesligamentoUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(
    vinculoId: string,
    motivo: MotivoDesligamento | null,
  ): Promise<ProcessoDesligamento> {
    return this.repositorio.definirMotivo(vinculoId, motivo);
  }
}

@Injectable({ providedIn: 'root' })
export class DefinirPagamentoDesligamentoUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(
    vinculoId: string,
    pagoEm: string | null,
  ): Promise<ProcessoDesligamento> {
    return this.repositorio.definirPagamento(vinculoId, pagoEm);
  }
}

@Injectable({ providedIn: 'root' })
export class DefinirEstadoDesligamentoUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(
    vinculoId: string,
    estado: EstadoDesligamento,
  ): Promise<ProcessoDesligamento> {
    return this.repositorio.definirEstado(vinculoId, estado);
  }
}

@Injectable({ providedIn: 'root' })
export class BaixarDossieDesligamentoUseCase {
  private readonly repositorio = inject(RepositorioDesligamentos);

  executar(vinculoId: string): Promise<ArquivoDossie> {
    return this.repositorio.baixarDossie(vinculoId);
  }
}
