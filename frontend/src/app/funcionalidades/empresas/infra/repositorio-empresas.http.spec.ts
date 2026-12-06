import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepositorioEmpresas } from '../aplicacao/repositorio-empresas';
import { RepositorioEmpresasHttp } from './repositorio-empresas.http';

const empresa = {
  id: 'e1',
  nome: 'Acme Ltda',
  cnpj: '11222333000181',
  criadoEm: '',
};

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
    req.flush({ itens: [empresa], total: 1 });

    await expect(promise).resolves.toEqual({ itens: [empresa], total: 1 });
  });

  it('obter lê a empresa pelo id', async () => {
    const promise = repositorio.obter('e1');

    const req = httpMock.expectOne('/empresas/e1');
    expect(req.request.method).toBe('GET');
    req.flush(empresa);

    await expect(promise).resolves.toEqual(empresa);
  });

  it('criar manda nome e CNPJ no corpo', async () => {
    const promise = repositorio.criar({
      nome: 'Acme Ltda',
      cnpj: '11222333000181',
    });

    const req = httpMock.expectOne('/empresas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      nome: 'Acme Ltda',
      cnpj: '11222333000181',
    });
    req.flush(empresa, { status: 201, statusText: 'Created' });

    await expect(promise).resolves.toEqual(empresa);
  });

  it('modelo lê a lista de itens', async () => {
    const promise = repositorio.modelo('e1');

    const req = httpMock.expectOne('/empresas/e1/modelo');
    expect(req.request.method).toBe('GET');
    req.flush([{ tipo: 'CPF', obrigatorio: true }]);

    await expect(promise).resolves.toEqual([
      { tipo: 'CPF', obrigatorio: true },
    ]);
  });

  it('salvarModelo manda a lista inteira em itens', async () => {
    const itens = [{ tipo: 'CPF', obrigatorio: true }];
    const promise = repositorio.salvarModelo('e1', itens);

    const req = httpMock.expectOne('/empresas/e1/modelo');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ itens });
    req.flush(itens);

    await expect(promise).resolves.toEqual(itens);
  });
});
