import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPessoas } from '../aplicacao/repositorio-pessoas';
import { RepositorioPessoasHttp } from './repositorio-pessoas.http';

describe('RepositorioPessoasHttp', () => {
  let repositorio: RepositorioPessoas;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioPessoas, useClass: RepositorioPessoasHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioPessoas);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('buscar manda o termo no corpo e devolve a lista', async () => {
    const promise = repositorio.buscar('maria');

    const req = httpMock.expectOne('/pessoas/buscar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ termo: 'maria' });
    req.flush([{ id: 'p1', nome: 'Maria Teste' }]);

    await expect(promise).resolves.toEqual([{ id: 'p1', nome: 'Maria Teste' }]);
  });

  it('criar manda só o nome', async () => {
    const promise = repositorio.criar('Maria Teste');

    const req = httpMock.expectOne('/pessoas');
    expect(req.request.body).toEqual({ nome: 'Maria Teste' });
    req.flush({ id: 'p1', nome: 'Maria Teste' });

    await expect(promise).resolves.toEqual({ id: 'p1', nome: 'Maria Teste' });
  });
});
