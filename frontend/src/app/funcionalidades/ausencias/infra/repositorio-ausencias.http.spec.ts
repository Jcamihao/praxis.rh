import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioAusencias } from '../aplicacao/repositorio-ausencias';
import { RepositorioAusenciasHttp } from './repositorio-ausencias.http';

describe('RepositorioAusenciasHttp', () => {
  let repositorio: RepositorioAusencias;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioAusencias, useClass: RepositorioAusenciasHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioAusencias);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista pedidos pela situação e devolve os itens', async () => {
    const pendente = repositorio.pedidos('PEDIDA');
    const req = http.expectOne((r) => r.url === '/ausencias/pedidos');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('situacao')).toBe('PEDIDA');
    req.flush({ itens: [{ id: 'p1' }] });
    expect(await pendente).toEqual([{ id: 'p1' }]);
  });

  it('calendário vai com de e ate', async () => {
    const pendente = repositorio.calendario('2026-12-01', '2027-01-18');
    const req = http.expectOne((r) => r.url === '/ausencias/calendario');
    expect(req.request.params.get('de')).toBe('2026-12-01');
    expect(req.request.params.get('ate')).toBe('2027-01-18');
    req.flush({ itens: [] });
    await pendente;
  });

  it('saldo de férias da pessoa lê os períodos do vínculo', async () => {
    const pendente = repositorio.saldoFerias('v1');
    const req = http.expectOne('/vinculos/v1/saldo-ferias');
    expect(req.request.method).toBe('GET');
    req.flush({ periodos: [{ saldo: 18, fracoes: 1 }] });
    expect(await pendente).toEqual([{ saldo: 18, fracoes: 1 }] as never);
  });

  it('saldos vão com o limite', async () => {
    const pendente = repositorio.saldos(4);
    const req = http.expectOne((r) => r.url === '/ausencias/saldos');
    expect(req.request.params.get('limite')).toBe('4');
    req.flush({ itens: [] });
    await pendente;
  });

  it('aprovar e desfazer-decisao são POST sem corpo; recusar leva corpo vazio', async () => {
    const a = repositorio.decidir('p1', 'aprovar');
    const reqA = http.expectOne('/ausencias/p1/aprovar');
    expect(reqA.request.method).toBe('POST');
    expect(reqA.request.body).toBeNull();
    reqA.flush({});
    await a;

    const d = repositorio.decidir('p1', 'desfazer-decisao');
    const reqD = http.expectOne('/ausencias/p1/desfazer-decisao');
    expect(reqD.request.body).toBeNull();
    reqD.flush({});
    await d;

    const r = repositorio.decidir('p1', 'recusar');
    const reqR = http.expectOne('/ausencias/p1/recusar');
    expect(reqR.request.method).toBe('POST');
    expect(reqR.request.body).toEqual({});
    reqR.flush({});
    await r;
  });

  it('novo pedido é POST /ausencias/pedidos com o corpo do contrato', async () => {
    const pedido = {
      vinculoId: 'v1',
      tipo: 'FERIAS' as const,
      inicio: '2026-12-20',
      fim: '2026-12-29',
    };
    const pendente = repositorio.criarPedido(pedido);
    const req = http.expectOne('/ausencias/pedidos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(pedido);
    req.flush({});
    await pendente;
  });
});
