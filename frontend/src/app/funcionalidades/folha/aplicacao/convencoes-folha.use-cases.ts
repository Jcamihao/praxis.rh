import { inject, Injectable } from '@angular/core';
import type {
  ConvencaoFolha,
  CorpoConvencao,
} from '../dominio/convencao-folha';
import { RepositorioConvencoesFolha } from './repositorio-convencoes-folha';

@Injectable({ providedIn: 'root' })
export class ListarConvencoesFolhaUseCase {
  private readonly repositorio = inject(RepositorioConvencoesFolha);

  executar(empresaClienteId: string): Promise<ConvencaoFolha[]> {
    return this.repositorio.listar(empresaClienteId);
  }
}

@Injectable({ providedIn: 'root' })
export class CriarConvencaoFolhaUseCase {
  private readonly repositorio = inject(RepositorioConvencoesFolha);

  executar(
    empresaClienteId: string,
    corpo: CorpoConvencao,
  ): Promise<ConvencaoFolha> {
    return this.repositorio.criar(empresaClienteId, corpo);
  }
}

@Injectable({ providedIn: 'root' })
export class AtualizarConvencaoFolhaUseCase {
  private readonly repositorio = inject(RepositorioConvencoesFolha);

  executar(id: string, corpo: CorpoConvencao): Promise<ConvencaoFolha> {
    return this.repositorio.atualizar(id, corpo);
  }
}
