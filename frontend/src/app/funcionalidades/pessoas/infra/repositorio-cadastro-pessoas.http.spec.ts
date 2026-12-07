import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioCadastroPessoas } from '../aplicacao/repositorio-cadastro-pessoas';
import { RepositorioCadastroPessoasHttp } from './repositorio-cadastro-pessoas.http';

describe('RepositorioCadastroPessoasHttp', () => {
  let repositorio: RepositorioCadastroPessoas;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioCadastroPessoas,
          useClass: RepositorioCadastroPessoasHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioCadastroPessoas);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('criar pessoa é POST /pessoas com só o nome', async () => {
    const pedido = repositorio.criarPessoa('Ana Souza');
    const req = http.expectOne('/pessoas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nome: 'Ana Souza' });
    req.flush({ id: 'p1' });
    expect(await pedido).toEqual({ id: 'p1' });
  });

  it('vínculo é POST em /pessoas/:id/vinculos e alteração é PATCH em /vinculos/:id', async () => {
    const criar = repositorio.criarVinculo('p1', {
      empresaClienteId: 'e1',
      cargo: 'Vendedora',
      dataAdmissao: '2026-12-05',
      area: 'Comercial',
      gestorVinculoId: null,
    });
    const reqC = http.expectOne('/pessoas/p1/vinculos');
    expect(reqC.request.method).toBe('POST');
    reqC.flush({ id: 'v1' });
    await criar;

    const alterar = repositorio.atualizarVinculo('v1', { area: null });
    const reqA = http.expectOne('/vinculos/v1');
    expect(reqA.request.method).toBe('PATCH');
    expect(reqA.request.body).toEqual({ area: null });
    reqA.flush({ id: 'v1' });
    await alterar;
  });

  it('atualizar dados é PATCH em /pessoas/:id só com os campos enviados', async () => {
    const atualizar = repositorio.atualizarPessoa('p1', {
      telefone: '11999998888',
    });
    const req = http.expectOne('/pessoas/p1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ telefone: '11999998888' });
    req.flush({});
    await atualizar;
  });

  it('null no corpo do PATCH passa cru: é o pedido de limpar o campo', async () => {
    const atualizar = repositorio.atualizarPessoa('p1', { cpf: null });
    const req = http.expectOne('/pessoas/p1');
    expect(req.request.body).toEqual({ cpf: null });
    req.flush({});
    await atualizar;
  });
});
