import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPanorama } from '../aplicacao/repositorio-panorama';
import { RepositorioPanoramaHttp } from './repositorio-panorama.http';

describe('RepositorioPanoramaHttp', () => {
  let repositorio: RepositorioPanorama;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioPanorama, useClass: RepositorioPanoramaHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioPanorama);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lê o detalhe com o panorama no formato do backend (módulo desligado = null)', async () => {
    const pendente = repositorio.obter('p1');
    http.expectOne('/pessoas/p1/panorama').flush({
      id: 'p1',
      nome: 'Bruno Carvalho',
      cpf: null,
      rg: null,
      nascimento: null,
      endereco: null,
      telefone: null,
      vinculos: [],
      admissoes: [],
      documentosVencimento: { vencidos: 0, aVencer30: 0 },
      panorama: {
        data: '2026-12-11',
        porVinculo: [
          {
            vinculoId: 'v1',
            empresaClienteId: 'e1',
            ponto: {
              referencia: '2026-12',
              trabalhadoMin: 0,
              saldoMesMin: 0,
              saldoBancoMin: 360,
              qtdPendencias: 1,
            },
            ferias: null,
            afastamentos: null,
          },
        ],
      },
    });
    const detalhe = await pendente;
    expect(detalhe.panorama.porVinculo[0].ponto?.saldoBancoMin).toBe(360);
    expect(detalhe.panorama.porVinculo[0].ferias).toBeNull();
  });
});
