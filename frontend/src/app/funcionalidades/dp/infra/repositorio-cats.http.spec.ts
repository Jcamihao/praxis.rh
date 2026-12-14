import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioCats } from '../aplicacao/repositorio-cats';
import { RepositorioCatsHttp } from './repositorio-cats.http';

function preparar(): {
  repositorio: RepositorioCats;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RepositorioCats, useClass: RepositorioCatsHttp },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioCats),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioCatsHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista pelo estado na query', async () => {
    const pendente = ctx.repositorio.listar('enviada');
    const req = ctx.http.expectOne((r) => r.url === '/dp/cats');
    expect(req.request.params.get('estado')).toBe('enviada');
    req.flush({ itens: [], ilegiveis: 0 });
    await pendente;
  });

  it('registra com o corpo e envia por POST na rota do id', async () => {
    const registrar = ctx.repositorio.registrar({
      vinculoId: 'v1',
      ocorridoEm: '2026-12-01T09:15',
      tipo: 'TRAJE',
      natureza: 'Queda no trajeto',
    });
    const post = ctx.http.expectOne('/dp/cats');
    expect(post.request.body).toEqual({
      vinculoId: 'v1',
      ocorridoEm: '2026-12-01T09:15',
      tipo: 'TRAJE',
      natureza: 'Queda no trajeto',
    });
    post.flush({ id: 'c1', enviadoEm: null });
    await registrar;

    const enviar = ctx.repositorio.enviar('c1');
    const req = ctx.http.expectOne('/dp/cats/c1/enviar');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 'c1', enviadoEm: '2026-12-02' });
    expect(await enviar).toEqual({ id: 'c1', enviadoEm: '2026-12-02' });
  });
});
