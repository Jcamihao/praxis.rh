import { inject, Injectable } from '@angular/core';
import type { Holerite } from '../dominio/holerite';
import type { ResumoConsolidacao } from '../dominio/consolidacao';
import type {
  Competencia,
  DescontoFolha,
  NovoAdiantamento,
  NovoDesconto,
  ResultadoCalculo,
} from '../dominio/folha';
import { RepositorioFolha } from './repositorio-folha';

export class CompetenciaNaoEncontradaError extends Error {
  constructor() {
    super('Competência não encontrada.');
  }
}

@Injectable({ providedIn: 'root' })
export class ListarCompetenciasUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(empresaClienteId: string, ano: number): Promise<Competencia[]> {
    return this.repositorio.listarCompetencias(empresaClienteId, ano);
  }
}

/** Sem GET por id no backend: a competência é achada na lista do ano da empresa. */
@Injectable({ providedIn: 'root' })
export class ObterCompetenciaUseCase {
  private readonly listar = inject(ListarCompetenciasUseCase);

  async executar(
    empresaClienteId: string,
    ano: number,
    competenciaId: string,
  ): Promise<Competencia> {
    const achada = (await this.listar.executar(empresaClienteId, ano)).find(
      (c) => c.id === competenciaId,
    );
    if (!achada) throw new CompetenciaNaoEncontradaError();
    return achada;
  }
}

@Injectable({ providedIn: 'root' })
export class AbrirCompetenciaUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(
    empresaClienteId: string,
    ano: number,
    mes: number,
  ): Promise<Competencia> {
    return this.repositorio.abrirCompetencia(empresaClienteId, ano, mes);
  }
}

@Injectable({ providedIn: 'root' })
export class ConsolidarCompetenciaUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(competenciaId: string): Promise<ResumoConsolidacao> {
    return this.repositorio.consolidar(competenciaId);
  }
}

@Injectable({ providedIn: 'root' })
export class CalcularCompetenciaUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(competenciaId: string): Promise<ResultadoCalculo> {
    return this.repositorio.calcular(competenciaId);
  }
}

@Injectable({ providedIn: 'root' })
export class FecharCompetenciaUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(competenciaId: string): Promise<unknown> {
    return this.repositorio.fechar(competenciaId);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterHoleriteUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(linhaId: string): Promise<Holerite> {
    return this.repositorio.holerite(linhaId);
  }
}

@Injectable({ providedIn: 'root' })
export class BaixarHoleritePdfUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(linhaId: string): Promise<Blob> {
    return this.repositorio.holeritePdf(linhaId);
  }
}

export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;

@Injectable({ providedIn: 'root' })
export class ReabrirCompetenciaUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(competenciaId: string, motivo: string): Promise<unknown> {
    return this.repositorio.reabrir(competenciaId, motivo.trim());
  }
}

@Injectable({ providedIn: 'root' })
export class LancarAdiantamentoUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(
    competenciaId: string,
    adiantamento: NovoAdiantamento,
  ): Promise<unknown> {
    return this.repositorio.lancarAdiantamento(competenciaId, adiantamento);
  }
}

@Injectable({ providedIn: 'root' })
export class ListarDescontosUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(competenciaId: string): Promise<DescontoFolha[]> {
    return this.repositorio.listarDescontos(competenciaId);
  }
}

@Injectable({ providedIn: 'root' })
export class ProporDescontoUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(desconto: NovoDesconto): Promise<unknown> {
    return this.repositorio.proporDesconto(desconto);
  }
}

@Injectable({ providedIn: 'root' })
export class AprovarDescontoUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(descontoId: string): Promise<unknown> {
    return this.repositorio.aprovarDesconto(descontoId);
  }
}

@Injectable({ providedIn: 'root' })
export class CancelarDescontoUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  executar(descontoId: string): Promise<unknown> {
    return this.repositorio.cancelarDesconto(descontoId);
  }
}
