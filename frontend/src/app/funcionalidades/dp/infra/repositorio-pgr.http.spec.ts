import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPgr } from '../aplicacao/repositorio-pgr';
import { RepositorioPgrHttp } from './repositorio-pgr.http';

function preparar(): {
  repositorio: RepositorioPgr;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RepositorioPgr, useClass: RepositorioPgrHttp },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioPgr),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioPgrHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista por empresa na query e sem query quando vazio', async () => {
    const pendente = ctx.repositorio.listar('e1');
    const req = ctx.http.expectOne((r) => r.url === '/dp/pgr');
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    req.flush({ itens: [], ilegiveis: 0 });
    await pendente;

    const semEmpresa = ctx.repositorio.listar();
    const vazio = ctx.http.expectOne((r) => r.url === '/dp/pgr');
    expect(vazio.request.params.keys()).toEqual([]);
    vazio.flush({ itens: [], ilegiveis: 0 });
    await semEmpresa;
  });

  it('registra, atualiza por PATCH e trata cargo nulo', async () => {
    const registrar = ctx.repositorio.registrar({
      empresaClienteId: 'e1',
      risco: 'GRAU_2',
      agentes: 'Ruído',
    });
    const post = ctx.http.expectOne('/dp/pgr');
    expect(post.request.body).toEqual({
      empresaClienteId: 'e1',
      risco: 'GRAU_2',
      agentes: 'Ruído',
    });
    post.flush({ id: 'p1', cargo: null });
    expect(await registrar).toEqual({ id: 'p1', cargo: null });

    const atualizar = ctx.repositorio.atualizar('p1', { risco: 'GRAU_4' });
    const patch = ctx.http.expectOne('/dp/pgr/p1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ risco: 'GRAU_4' });
    patch.flush({ id: 'p1' });
    await atualizar;
  });

  it('situação e assinatura usam a rota do PGR', async () => {
    const situacao = ctx.repositorio.situacaoAssinatura('p1');
    ctx.http
      .expectOne('/dp/pgr/p1/assinatura')
      .flush({ hashAtual: 'h', assinatura: null });
    await situacao;

    const assinar = ctx.repositorio.assinar('p1', 'h');
    const req = ctx.http.expectOne('/dp/pgr/p1/assinar');
    expect(req.request.body).toEqual({ hashConteudo: 'h' });
    req.flush({ id: 's1' });
    await assinar;
  });
});
