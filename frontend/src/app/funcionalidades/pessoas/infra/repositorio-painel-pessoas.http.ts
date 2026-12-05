import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { FiltroPainel, PainelPessoas } from '../dominio/painel';
import { RepositorioPainelPessoas } from '../aplicacao/repositorio-painel-pessoas';

@Injectable()
export class RepositorioPainelPessoasHttp extends RepositorioPainelPessoas {
  private readonly http = inject(HttpClient);

  // Só a situação vai à API: a busca fica no front, sobre a lista já carregada (decisão do dono, contrato do front).
  painel(filtro: FiltroPainel): Promise<PainelPessoas> {
    let params = new HttpParams().set('situacao', filtro.situacao);
    if (filtro.empresaClienteId) {
      params = params.set('empresaClienteId', filtro.empresaClienteId);
    }
    return firstValueFrom(
      this.http.get<PainelPessoas>('/pessoas/painel', { params }),
    );
  }
}
