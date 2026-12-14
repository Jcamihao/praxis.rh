import { inject, Injectable } from '@angular/core';
import { ListarTodasEmpresasUseCase } from '../../empresas/aplicacao/listar-todas-empresas.use-case';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';

export type PessoaDoDp = {
  pessoaId: string;
  nome: string;
  cargo: string;
  empresaClienteId: string;
};

export type MapaPessoasDoDp = {
  porVinculo: Map<string, PessoaDoDp>;
  nomeDaEmpresa: Map<string, string>;
};

/**
 * Nome, cargo e empresa por vínculo para as telas do DP (as rotas do DP trazem só ids).
 * Uma chamada de painel por empresa, não por linha.
 */
@Injectable({ providedIn: 'root' })
export class PessoasDoDp {
  private readonly empresas = inject(ListarTodasEmpresasUseCase);
  private readonly painel = inject(CarregarPainelPessoasUseCase);

  async carregar(): Promise<MapaPessoasDoDp> {
    const empresas = await this.empresas.executar();
    const porVinculo = new Map<string, PessoaDoDp>();
    for (const empresa of empresas) {
      const dados = await this.painel.executar({
        situacao: 'TODOS',
        empresaClienteId: empresa.id,
      });
      for (const area of dados.areas) {
        for (const pessoa of area.itens) {
          porVinculo.set(pessoa.vinculoId, {
            pessoaId: pessoa.pessoaId,
            nome: pessoa.nome,
            cargo: pessoa.cargo,
            empresaClienteId: empresa.id,
          });
        }
      }
    }
    const nomeDaEmpresa = new Map(empresas.map((e) => [e.id, e.nome]));
    return { porVinculo, nomeDaEmpresa };
  }
}
