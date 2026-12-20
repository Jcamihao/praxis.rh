import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioUsuarios } from '../aplicacao/repositorio-usuarios';
import { RepositorioUsuariosHttp } from './repositorio-usuarios.http';

describe('RepositorioUsuariosHttp', () => {
  let repositorio: RepositorioUsuarios;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioUsuarios, useClass: RepositorioUsuariosHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioUsuarios);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista com GET em /usuarios', async () => {
    const pedido = repositorio.listar();
    const req = http.expectOne('/usuarios');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 'u1' }]);
    expect(await pedido).toEqual([{ id: 'u1' }]);
  });

  it('cria com POST em /usuarios e corpo exato', async () => {
    const pedido = repositorio.criar({
      nome: 'Ana',
      email: 'ana@empresa.com',
      papel: 'ANALISTA',
      modulos: ['PONTO'],
    });
    const req = http.expectOne('/usuarios');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      nome: 'Ana',
      email: 'ana@empresa.com',
      papel: 'ANALISTA',
      modulos: ['PONTO'],
    });
    req.flush({ id: 'u1', estado: 'PENDENTE', email: 'ana@empresa.com' });
    await pedido;
  });

  it('altera com PATCH em /usuarios/:id', async () => {
    const pedido = repositorio.alterar('u1', { ativo: false });
    const req = http.expectOne('/usuarios/u1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ ativo: false });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await pedido;
  });

  it('responsáveis com GET em /usuarios/responsaveis', async () => {
    const pedido = repositorio.listarResponsaveis();
    const req = http.expectOne('/usuarios/responsaveis');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 'u1', nome: 'Ana' }]);
    expect(await pedido).toEqual([{ id: 'u1', nome: 'Ana' }]);
  });

  it('reenvia convite com POST em /convites/:id/reenviar', async () => {
    const pedido = repositorio.reenviarConvite('u1');
    const req = http.expectOne('/convites/u1/reenviar');
    expect(req.request.method).toBe('POST');
    req.flush({ estado: 'PENDENTE' }, { status: 202, statusText: 'Accepted' });
    expect(await pedido).toEqual({ estado: 'PENDENTE' });
  });

  it('reativa com POST em /usuarios/:id/reativar', async () => {
    const pedido = repositorio.reativar('u1');
    const req = http.expectOne('/usuarios/u1/reativar');
    expect(req.request.method).toBe('POST');
    req.flush({ estado: 'PENDENTE' }, { status: 202, statusText: 'Accepted' });
    expect(await pedido).toEqual({ estado: 'PENDENTE' });
  });
});
