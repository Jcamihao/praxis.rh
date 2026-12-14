import { inject, Injectable } from '@angular/core';
import type {
  AfastamentoDto,
  FiltroAfastamentos,
  ListaAfastamentos,
  NovoAfastamento,
  Prorrogacao,
} from '../dominio/afastamento';
import { RepositorioAfastamentos } from './repositorio-afastamentos';

@Injectable({ providedIn: 'root' })
export class ListarAfastamentosUseCase {
  private readonly repositorio = inject(RepositorioAfastamentos);

  executar(filtro: FiltroAfastamentos): Promise<ListaAfastamentos> {
    return this.repositorio.listar(filtro);
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarAfastamentoUseCase {
  private readonly repositorio = inject(RepositorioAfastamentos);

  executar(novo: NovoAfastamento): Promise<AfastamentoDto> {
    return this.repositorio.registrar(novo);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterPrazoAfastamentoUseCase {
  private readonly repositorio = inject(RepositorioAfastamentos);

  executar(id: string): Promise<AfastamentoDto> {
    return this.repositorio.obterPrazo(id);
  }
}

@Injectable({ providedIn: 'root' })
export class EncerrarAfastamentoUseCase {
  private readonly repositorio = inject(RepositorioAfastamentos);

  executar(id: string, fim: string): Promise<AfastamentoDto> {
    return this.repositorio.encerrar(id, fim);
  }
}

@Injectable({ providedIn: 'root' })
export class ProrrogarAfastamentoUseCase {
  private readonly repositorio = inject(RepositorioAfastamentos);

  executar(id: string, prorrogacao: Prorrogacao): Promise<AfastamentoDto> {
    return this.repositorio.prorrogar(id, prorrogacao);
  }
}
