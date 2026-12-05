import { inject, Injectable } from '@angular/core';
import type { AjustePonto, FeriadoPonto, JornadaPonto } from '../dominio/ponto';
import { RepositorioPonto } from './repositorio-ponto';

/** Jornada da pessoa (entrada prevista, jornada diária, dias úteis). */
@Injectable({ providedIn: 'root' })
export class SalvarJornadaPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(vinculoId: string, jornada: JornadaPonto): Promise<JornadaPonto> {
    return this.repositorio.salvarJornada(vinculoId, jornada);
  }
}

/** Ajuste de banco: só entra e sai (sem editar). Minutos com sinal, diferente de zero. */
@Injectable({ providedIn: 'root' })
export class CriarAjusteBancoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(
    vinculoId: string,
    ajuste: { dia: string; minutos: number; motivo: string },
  ): Promise<AjustePonto> {
    return this.repositorio.criarAjuste(vinculoId, ajuste);
  }
}

@Injectable({ providedIn: 'root' })
export class ApagarAjusteBancoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(vinculoId: string, id: string): Promise<void> {
    return this.repositorio.apagarAjuste(vinculoId, id);
  }
}

/** Feriados e pontes do escritório, cadastrados à mão (o contrato não traz tabela oficial). */
@Injectable({ providedIn: 'root' })
export class CriarFeriadoPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(feriado: { dia: string; nome: string }): Promise<FeriadoPonto> {
    return this.repositorio.criarFeriado(feriado);
  }
}

@Injectable({ providedIn: 'root' })
export class ApagarFeriadoPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(id: string): Promise<void> {
    return this.repositorio.apagarFeriado(id);
  }
}

/** Feriados de um ano (a tela de feriados navega entre anos). */
@Injectable({ providedIn: 'root' })
export class ListarFeriadosPontoUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  executar(ano: number): Promise<FeriadoPonto[]> {
    return this.repositorio.feriados(ano);
  }
}
