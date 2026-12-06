import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioInicio } from '../aplicacao/repositorio-inicio';
import { RepositorioInicioHttp } from './repositorio-inicio.http';

describe('RepositorioInicioHttp', () => {
  let repositorio: RepositorioInicio;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioInicio, useClass: RepositorioInicioHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioInicio);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('faz GET /inicio e devolve o corpo como está', async () => {
    const corpo = {
      data: '2026-12-05',
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      pedidos: null,
      chegadas: [],
      pedidosPendentes: [],
      pendenciasPonto: [],
      lembretes: { atrasados: 0, hoje: 1, proximos7Dias: 2 },
    };
    const pendente = repositorio.obter();
    const req = http.expectOne('/inicio');
    expect(req.request.method).toBe('GET');
    req.flush(corpo);
    expect(await pendente).toEqual(corpo);
  });
});
