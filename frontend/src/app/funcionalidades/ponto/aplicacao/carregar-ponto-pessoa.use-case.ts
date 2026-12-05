import { inject, Injectable } from '@angular/core';
import type {
  AjustePonto,
  FeriadoPonto,
  JornadaPonto,
  MesPonto,
} from '../dominio/ponto';
import { RepositorioPonto } from './repositorio-ponto';

export type PainelPontoPessoa = {
  mes: MesPonto;
  jornada: JornadaPonto;
  ajustes: AjustePonto[];
  feriados: FeriadoPonto[];
};

/** Tela de uma pessoa no ponto: mês, jornada, ajustes de banco e feriados do ano, em paralelo. */
@Injectable({ providedIn: 'root' })
export class CarregarPontoPessoaUseCase {
  private readonly repositorio = inject(RepositorioPonto);

  async executar(vinculoId: string, mes: string): Promise<PainelPontoPessoa> {
    const ano = Number(mes.slice(0, 4));
    const [mesPonto, jornada, ajustes, feriados] = await Promise.all([
      this.repositorio.mes(vinculoId, mes),
      this.repositorio.jornada(vinculoId),
      this.repositorio.ajustes(vinculoId),
      this.repositorio.feriados(ano),
    ]);
    return { mes: mesPonto, jornada, ajustes, feriados };
  }
}
