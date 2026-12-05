import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioCadastroPessoas } from '../aplicacao/repositorio-cadastro-pessoas';
import type {
  AlteracaoVinculo,
  DadosPessoais,
  DetalhePessoa,
  NovoVinculo,
  VinculoPessoa,
} from '../dominio/cadastro';

/** Adaptador HTTP do cadastro de pessoa e vínculo. Sem regra: monta URL e corpo. */
@Injectable()
export class RepositorioCadastroPessoasHttp extends RepositorioCadastroPessoas {
  private readonly http = inject(HttpClient);

  criarPessoa(nome: string): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>('/pessoas', { nome }));
  }

  obter(id: string): Promise<DetalhePessoa> {
    return firstValueFrom(this.http.get<DetalhePessoa>(`/pessoas/${id}`));
  }

  atualizarPessoa(
    id: string,
    campos: Partial<DadosPessoais>,
  ): Promise<DetalhePessoa> {
    return firstValueFrom(
      this.http.patch<DetalhePessoa>(`/pessoas/${id}`, campos),
    );
  }

  criarVinculo(pessoaId: string, novo: NovoVinculo): Promise<VinculoPessoa> {
    return firstValueFrom(
      this.http.post<VinculoPessoa>(`/pessoas/${pessoaId}/vinculos`, novo),
    );
  }

  atualizarVinculo(
    id: string,
    alteracao: AlteracaoVinculo,
  ): Promise<VinculoPessoa> {
    return firstValueFrom(
      this.http.patch<VinculoPessoa>(`/vinculos/${id}`, alteracao),
    );
  }
}
