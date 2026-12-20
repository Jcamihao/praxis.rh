import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioCalendario } from '../aplicacao/repositorio-calendario';
import { RepositorioCalendarioHttp } from './repositorio-calendario.http';

describe('RepositorioCalendarioHttp', () => {
  let repositorio: RepositorioCalendario;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioCalendario, useClass: RepositorioCalendarioHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioCalendario);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('painel com GET em /dp/calendario/:empresa/:competencia', async () => {
    const pedido = repositorio.obterPainel('e1', '2027-01');
    const req = http.expectOne('/dp/calendario/e1/2027-01');
    expect(req.request.method).toBe('GET');
    req.flush({ linhas: [] });
    expect(await pedido).toEqual({ linhas: [] });
  });

  it('estado com PUT no código e corpo só com o estado', async () => {
    const pedido = repositorio.definirEstado(
      'e1',
      '2027-01',
      'GPS',
      'CONFERIDO',
    );
    const req = http.expectOne('/dp/calendario/e1/2027-01/GPS');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ estado: 'CONFERIDO' });
    req.flush({ codigo: 'GPS' });
    await pedido;
  });

  it('responsável com PUT em /responsavel e null para limpar', async () => {
    const pedido = repositorio.definirResponsavel('e1', '2027-01', 'GPS', null);
    const req = http.expectOne('/dp/calendario/e1/2027-01/GPS/responsavel');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ responsavelId: null });
    req.flush({ codigo: 'GPS' });
    await pedido;
  });
});
