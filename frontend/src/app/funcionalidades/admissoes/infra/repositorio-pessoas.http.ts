import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { PessoaOpcao } from '../aplicacao/repositorio-pessoas';
import { RepositorioPessoas } from '../aplicacao/repositorio-pessoas';

@Injectable()
export class RepositorioPessoasHttp extends RepositorioPessoas {
  private readonly http = inject(HttpClient);

  buscar(termo: string): Promise<PessoaOpcao[]> {
    return firstValueFrom(
      this.http.post<PessoaOpcao[]>('/pessoas/buscar', { termo }),
    );
  }

  criar(nome: string): Promise<PessoaOpcao> {
    return firstValueFrom(this.http.post<PessoaOpcao>('/pessoas', { nome }));
  }
}
