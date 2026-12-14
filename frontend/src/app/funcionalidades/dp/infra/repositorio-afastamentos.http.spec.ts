import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioAfastamentos } from '../aplicacao/repositorio-afastamentos';
import { RepositorioAfastamentosHttp } from './repositorio-afastamentos.http';

function preparar(): {
  repositorio: RepositorioAfastamentos;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: RepositorioAfastamentos,
        useClass: RepositorioAfastamentosHttp,
      },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioAfastamentos),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioAfastamentosHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista com vínculo e estado na query, sem query quando vazio', async () => {
    const pendente = ctx.repositorio.listar({
      vinculoId: 'v1',
      estado: 'aberto',
    });
    const req = ctx.http.expectOne((r) => r.url === '/dp/afastamentos');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('vinculoId')).toBe('v1');
    expect(req.request.params.get('estado')).toBe('aberto');
    req.flush({ itens: [], ilegiveis: 2 });
    expect(await pendente).toEqual({ itens: [], ilegiveis: 2 });

    const semFiltro = ctx.repositorio.listar({});
    const reqVazio = ctx.http.expectOne((r) => r.url === '/dp/afastamentos');
    expect(reqVazio.request.params.keys()).toEqual([]);
    reqVazio.flush({ itens: [], ilegiveis: 0 });
    await semFiltro;
  });

  it('registra com o corpo do afastamento e sem campos opcionais vazios', async () => {
    const pendente = ctx.repositorio.registrar({
      vinculoId: 'v1',
      especie: 'OUTRA',
      inicio: '2026-12-01',
    });
    const req = ctx.http.expectOne('/dp/afastamentos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      vinculoId: 'v1',
      especie: 'OUTRA',
      inicio: '2026-12-01',
    });
    req.flush({ id: 'a1', fim: null, prazo: null });
    expect(await pendente).toEqual({ id: 'a1', fim: null, prazo: null });
  });

  it('prazo é GET no id; encerrar é PATCH com fim; prorrogar é POST com inicio e fim', async () => {
    const prazo = ctx.repositorio.obterPrazo('a1');
    ctx.http
      .expectOne('/dp/afastamentos/a1/prazo')
      .flush({ id: 'a1', prazo: null });
    await prazo;

    const encerrar = ctx.repositorio.encerrar('a1', '2026-12-20');
    const patch = ctx.http.expectOne('/dp/afastamentos/a1/fim');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ fim: '2026-12-20' });
    patch.flush({ id: 'a1' });
    await encerrar;

    const prorrogar = ctx.repositorio.prorrogar('a1', {
      inicio: '2026-12-21',
      fim: '2027-01-10',
    });
    const post = ctx.http.expectOne('/dp/afastamentos/a1/prorrogacoes');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      inicio: '2026-12-21',
      fim: '2027-01-10',
    });
    post.flush({ id: 'a1' });
    await prorrogar;
  });
});
