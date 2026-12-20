import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioConferencia } from '../aplicacao/repositorio-conferencia';
import { RepositorioConferenciaHttp } from './repositorio-conferencia.http';

describe('RepositorioConferenciaHttp', () => {
  let repositorio: RepositorioConferencia;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioConferencia,
          useClass: RepositorioConferenciaHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioConferencia);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('conferência com GET em /dp/conferencia/:empresa/:competencia', async () => {
    const pedido = repositorio.obterConferencia('e1', '2027-01');
    const req = http.expectOne('/dp/conferencia/e1/2027-01');
    expect(req.request.method).toBe('GET');
    req.flush({ checagens: [] });
    expect(await pedido).toEqual({ checagens: [] });
  });

  it('registro com POST em /registro e sem corpo', async () => {
    const pedido = repositorio.registrar('e1', '2027-01');
    const req = http.expectOne('/dp/conferencia/e1/2027-01/registro');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush({ competencia: '2027-01' });
    await pedido;
  });

  it('indicadores com GET e meses na query quando pedido', async () => {
    const pedido = repositorio.listarIndicadores('e1', 6);
    const req = http.expectOne('/dp/conferencia/e1/indicadores?meses=6');
    expect(req.request.method).toBe('GET');
    req.flush({ itens: [] });
    await pedido;
  });

  it('indicadores sem meses não manda query', async () => {
    const pedido = repositorio.listarIndicadores('e1');
    const req = http.expectOne('/dp/conferencia/e1/indicadores');
    req.flush({ itens: [] });
    await pedido;
  });
});
