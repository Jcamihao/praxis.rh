import { inject, Injectable } from '@angular/core';
import { ErroValidacao } from '../dominio/erro-validacao';
import { validarModelo, type ItemModelo } from '../dominio/modelo-documentos';
import { RepositorioEmpresas } from './repositorio-empresas';

@Injectable({ providedIn: 'root' })
export class SalvarModeloUseCase {
  private readonly repositorio = inject(RepositorioEmpresas);

  async executar(
    empresaId: string,
    itens: ItemModelo[],
  ): Promise<ItemModelo[]> {
    const erro = validarModelo(itens);
    if (erro) throw new ErroValidacao(erro);
    return this.repositorio.salvarModelo(empresaId, itens);
  }
}
