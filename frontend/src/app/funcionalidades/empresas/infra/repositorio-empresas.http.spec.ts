import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepositorioEmpresas } from '../aplicacao/repositorio-empresas';
import { RepositorioEmpresasHttp } from './repositorio-empresas.http';

describe('RepositorioEmpresasHttp', () => {
  let repositorio: RepositorioEmpresas;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioEmpresas, useClass: RepositorioEmpresasHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioEmpresas);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('listar manda pagina e limite como query', async () => {
    const promise = repositorio.listar(1, 50);

    const req = httpMock.expectOne(
      (r) =>
        r.url === '/empresas' &&
        r.params.get('pagina') === '1' &&
        r.params.get('limite') === '50',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      itens: [
        { id: 'e1', nome: 'Acme Ltda', cnpj: '11222333000181', criadoEm: '' },
      ],
      total: 1,
    });

    await expect(promise).resolves.toEqual({
      itens: [
        { id: 'e1', nome: 'Acme Ltda', cnpj: '11222333000181', criadoEm: '' },
      ],
      total: 1,
    });
  });
});
