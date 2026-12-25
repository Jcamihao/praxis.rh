import { inject, Injectable } from '@angular/core';
import type {
  CancelamentoFeriasColetivas,
  DestinatarioAviso,
  FeriasColetivaDto,
  NovaColetiva,
  PreviaFeriasColetivas,
  ReciboAplicacao,
} from '../dominio/ferias-coletivas';
import { RepositorioFeriasColetivas } from './repositorio-ferias-coletivas';

/** Casos de uso de Férias coletivas. Finos por natureza: a regra é do backend. */
@Injectable()
export class ListarFeriasColetivasUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(
    empresaClienteId: string,
    ano: string,
  ): Promise<FeriasColetivaDto[]> {
    return this.repositorio.listar(empresaClienteId, ano);
  }
}

@Injectable()
export class ObterFeriasColetivasUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(id: string): Promise<PreviaFeriasColetivas> {
    return this.repositorio.obter(id);
  }
}

@Injectable()
export class CriarFeriasColetivasUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(nova: NovaColetiva): Promise<FeriasColetivaDto> {
    return this.repositorio.criar(nova);
  }
}

@Injectable()
export class RegistrarAvisoColetivaUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(
    id: string,
    destinatario: DestinatarioAviso,
    em: string,
  ): Promise<FeriasColetivaDto> {
    return this.repositorio.registrarAviso(id, destinatario, em);
  }
}

/** Aplicar é idempotente no backend; a tela não repete sozinha (resultado desconhecido confere por GET). */
@Injectable()
export class AplicarFeriasColetivasUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(id: string): Promise<ReciboAplicacao> {
    return this.repositorio.aplicar(id);
  }
}

@Injectable()
export class CancelarFeriasColetivasUseCase {
  private readonly repositorio = inject(RepositorioFeriasColetivas);

  executar(id: string): Promise<CancelamentoFeriasColetivas> {
    return this.repositorio.cancelar(id);
  }
}
