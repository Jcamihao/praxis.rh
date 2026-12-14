import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioSaudeDp } from '../aplicacao/repositorio-saude-dp';
import { RepositorioSaudeDpHttp } from './repositorio-saude-dp.http';

function preparar(): {
  repositorio: RepositorioSaudeDp;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RepositorioSaudeDp, useClass: RepositorioSaudeDpHttp },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioSaudeDp),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioSaudeDpHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('ativos sem ASO é GET sem query', async () => {
    const pendente = ctx.repositorio.ativosSemAso();
    const req = ctx.http.expectOne('/dp/saude/ativos-sem-aso');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ itens: [{ vinculoId: 'v1', motivo: 'SEM_ASO' }], total: 1 });
    expect(await pendente).toEqual({
      itens: [{ vinculoId: 'v1', motivo: 'SEM_ASO' }],
      total: 1,
    });
  });
});
