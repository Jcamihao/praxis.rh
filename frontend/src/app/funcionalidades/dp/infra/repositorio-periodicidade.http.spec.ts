import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPeriodicidade } from '../aplicacao/repositorio-periodicidade';
import { RepositorioPeriodicidadeHttp } from './repositorio-periodicidade.http';

function preparar(): {
  repositorio: RepositorioPeriodicidade;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: RepositorioPeriodicidade,
        useClass: RepositorioPeriodicidadeHttp,
      },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioPeriodicidade),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioPeriodicidadeHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('aplicável pela empresa na query', async () => {
    const pendente = ctx.repositorio.aplicavel('e1');
    const req = ctx.http.expectOne((r) => r.url === '/dp/periodicidade');
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    req.flush({
      aplicavel: { codigo: 'PERIODICO_PADRAO', mesesValidade: 12 },
      overrides: [],
    });
    expect(await pendente).toEqual({
      aplicavel: { codigo: 'PERIODICO_PADRAO', mesesValidade: 12 },
      overrides: [],
    });
  });

  it('overrides desembrulham o itens e aceitam lista vazia', async () => {
    const pendente = ctx.repositorio.listarOverrides('e1');
    const req = ctx.http.expectOne(
      (r) => r.url === '/dp/periodicidade/overrides',
    );
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    req.flush({ itens: [] });
    expect(await pendente).toEqual([]);
  });

  it('registra override por POST com empresa, regra e vigência', async () => {
    const registrar = ctx.repositorio.registrarOverride({
      empresaClienteId: 'e1',
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '2027-01-01',
    });
    const req = ctx.http.expectOne('/dp/periodicidade/overrides');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      empresaClienteId: 'e1',
      codigo: 'PERIODICO_EXPOSTO',
      vigenteDesde: '2027-01-01',
    });
    req.flush({ id: 'o1' });
    await registrar;
  });
});
