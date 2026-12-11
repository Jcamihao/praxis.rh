import { inject, Injectable } from '@angular/core';
import {
  ehLiquidoNegativo,
  type LinhaFolha,
  type EstadoCompetencia,
} from '../dominio/folha';
import { RepositorioFolha } from './repositorio-folha';

export type LinhaComPessoa = Omit<LinhaFolha, 'empresaClienteId' | 'pessoa'> & {
  nome: string;
  cargo: string;
  negativo: boolean;
};

export type LinhasComPessoas = {
  competenciaId: string;
  estado: EstadoCompetencia;
  linhas: LinhaComPessoa[];
};

@Injectable({ providedIn: 'root' })
export class CarregarLinhasUseCase {
  private readonly repositorio = inject(RepositorioFolha);

  async executar(competenciaId: string): Promise<LinhasComPessoas> {
    const dados = await this.repositorio.linhas(competenciaId);
    return {
      competenciaId: dados.competenciaId,
      estado: dados.estado,
      linhas: dados.linhas.map((linha) => ({
        id: linha.id,
        vinculoId: linha.vinculoId,
        liquido: linha.liquido,
        baseInss: linha.baseInss,
        baseIrrf: linha.baseIrrf,
        baseFgts: linha.baseFgts,
        avisos: linha.avisos,
        calculadaEm: linha.calculadaEm,
        verbas: linha.verbas,
        nome: linha.pessoa.nome,
        cargo: linha.pessoa.cargo,
        negativo: ehLiquidoNegativo(linha),
      })),
    };
  }
}
