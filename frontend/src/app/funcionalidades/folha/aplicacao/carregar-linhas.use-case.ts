import { inject, Injectable } from '@angular/core';
import {
  ehLiquidoNegativo,
  type LinhaFolha,
  type EstadoCompetencia,
} from '../dominio/folha';
import { PessoasDaFolha } from './pessoas-da-folha';
import { RepositorioFolha } from './repositorio-folha';

export type LinhaComPessoa = Omit<LinhaFolha, 'empresaClienteId'> & {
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
  private readonly pessoas = inject(PessoasDaFolha);

  async executar(competenciaId: string): Promise<LinhasComPessoas> {
    const [dados, porVinculo] = await Promise.all([
      this.repositorio.linhas(competenciaId),
      this.pessoas.porVinculo(),
    ]);
    return {
      competenciaId: dados.competenciaId,
      estado: dados.estado,
      linhas: dados.linhas.map((linha) => {
        const pessoa = porVinculo.get(linha.vinculoId);
        return {
          id: linha.id,
          vinculoId: linha.vinculoId,
          liquido: linha.liquido,
          baseInss: linha.baseInss,
          baseIrrf: linha.baseIrrf,
          baseFgts: linha.baseFgts,
          avisos: linha.avisos,
          calculadaEm: linha.calculadaEm,
          verbas: linha.verbas,
          nome: pessoa?.nome ?? 'Pessoa',
          cargo: pessoa?.cargo ?? '',
          negativo: ehLiquidoNegativo(linha),
        };
      }),
    };
  }
}
