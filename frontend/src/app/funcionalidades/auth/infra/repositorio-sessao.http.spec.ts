import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Perfil } from '../dominio/perfil';
import { RepositorioSessao } from '../aplicacao/repositorio-sessao';
import { RepositorioSessaoHttp } from './repositorio-sessao.http';

describe('RepositorioSessaoHttp', () => {
  const perfil: Perfil = {
    id: 'usuario-1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ADMIN',
    escritorio: { id: 'escritorio-1', nome: 'Escritorio' },
    modulos: ['ADMISSAO', 'PESSOAS'],
  };
  let repositorio: RepositorioSessao;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioSessao, useClass: RepositorioSessaoHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioSessao);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sairDeTodos chama POST /auth/sair-de-todos e aceita 204 sem corpo', async () => {
    const resultado = repositorio.sairDeTodos();

    const pedido = httpMock.expectOne('/auth/sair-de-todos');
    expect(pedido.request.method).toBe('POST');
    pedido.flush(null, { status: 204, statusText: 'No Content' });

    await expect(resultado).resolves.toBeUndefined();
  });

  it('entrar faz login e depois lê /auth/eu para montar o perfil', async () => {
    const resultado = repositorio.entrar('ana@escritorio.com', 'senha-123');

    const login = httpMock.expectOne('/auth/login');
    expect(login.request.method).toBe('POST');
    expect(login.request.body).toEqual({
      email: 'ana@escritorio.com',
      senha: 'senha-123',
    });
    login.flush({
      usuario: {
        id: 'usuario-1',
        nome: 'Ana',
        email: 'ana@escritorio.com',
        papel: 'ADMIN',
      },
    });
    await new Promise((resolver) => setTimeout(resolver, 0));

    httpMock.expectOne('/auth/eu').flush(perfil);
    await expect(resultado).resolves.toEqual(perfil);
  });

  it('renovar devolve true quando o servidor responde 204', async () => {
    const resultado = repositorio.renovar();

    httpMock
      .expectOne('/auth/renovar')
      .flush(null, { status: 204, statusText: 'No Content' });

    await expect(resultado).resolves.toBe(true);
  });

  it('renovar devolve false quando o servidor recusa', async () => {
    const resultado = repositorio.renovar();

    httpMock
      .expectOne('/auth/renovar')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );

    await expect(resultado).resolves.toBe(false);
  });

  it('sair faz POST em /auth/sair', async () => {
    const resultado = repositorio.sair();

    httpMock
      .expectOne('/auth/sair')
      .flush(null, { status: 204, statusText: 'No Content' });

    await expect(resultado).resolves.toBeUndefined();
  });
});
