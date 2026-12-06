import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPainelPessoas } from '../aplicacao/repositorio-painel-pessoas';
import { RepositorioPainelPessoasHttp } from './repositorio-painel-pessoas.http';

describe('RepositorioPainelPessoasHttp', () => {
  let repositorio: RepositorioPainelPessoas;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioPainelPessoas,
          useClass: RepositorioPainelPessoasHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioPainelPessoas);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envia só a situação na query, nunca o nome buscado', async () => {
    const pendente = repositorio.painel({ situacao: 'ATRASADO' });
    const req = http.expectOne((r) => r.url === '/pessoas/painel');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('situacao')).toBe('ATRASADO');
    expect(req.request.params.keys()).toEqual(['situacao']);
    req.flush({
      contadores: {
        todos: 0,
        naEmpresa: 0,
        atrasados: 0,
        ausentes: 0,
        emFerias: 0,
      },
      areas: [],
    });
    await pendente;
  });
});
