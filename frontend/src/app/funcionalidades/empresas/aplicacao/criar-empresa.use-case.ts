import { inject, Injectable } from '@angular/core';
import {
  apenasDigitos,
  validarNovaEmpresa,
  type Empresa,
  type NovaEmpresa,
} from '../dominio/empresa';
import { ErroValidacao } from '../dominio/erro-validacao';
import { RepositorioEmpresas } from './repositorio-empresas';

@Injectable({ providedIn: 'root' })
export class CriarEmpresaUseCase {
  private readonly repositorio = inject(RepositorioEmpresas);

  async executar(dados: NovaEmpresa): Promise<Empresa> {
    const erro = validarNovaEmpresa(dados);
    if (erro) throw new ErroValidacao(erro);
    return this.repositorio.criar({
      nome: dados.nome.trim(),
      cnpj: apenasDigitos(dados.cnpj),
    });
  }
}
