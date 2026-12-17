import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPonto } from '../aplicacao/repositorio-ponto';
import { RepositorioPontoHttp } from './repositorio-ponto.http';

describe('RepositorioPontoHttp', () => {
  let repositorio: RepositorioPonto;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioPonto, useClass: RepositorioPontoHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioPonto);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lembrar é POST na rota de pendências', async () => {
    const pendente = repositorio.lembrar('v1', '2026-12-04');
    const req = http.expectOne('/ponto/pendencias/v1/2026-12-04/lembrar');
    expect(req.request.method).toBe('POST');
    req.flush({ lembrado: true });
    await pendente;
  });

  it('gravar marcação é PUT em /ponto/:vinculo/:dia e desfazer é DELETE', async () => {
    const batidas = {
      entrada: '09:00',
      saidaIntervalo: null,
      retornoIntervalo: null,
      saida: '18:00',
      ajustada: true,
    };
    const g = repositorio.gravarMarcacao('v1', '2026-12-04', batidas);
    const reqG = http.expectOne('/ponto/v1/2026-12-04');
    expect(reqG.request.method).toBe('PUT');
    expect(reqG.request.body).toEqual(batidas);
    reqG.flush({});
    await g;

    const d = repositorio.desfazerMarcacao('v1', '2026-12-04');
    const reqD = http.expectOne('/ponto/v1/2026-12-04');
    expect(reqD.request.method).toBe('DELETE');
    reqD.flush({ tardia: '2026-11' });
    await expect(d).resolves.toEqual({ tardia: '2026-11' });
  });

  it('lê hoje, pendências e banco nas rotas fixas', async () => {
    const h = repositorio.hoje();
    http.expectOne('/ponto/hoje').flush({});
    await h;
    const p = repositorio.pendencias();
    http.expectOne('/ponto/pendencias').flush({ itens: [] });
    expect(await p).toEqual([]);
    const b = repositorio.bancoEquipe();
    http.expectOne('/ponto/banco-horas').flush({ equipeMin: 0, itens: [] });
    await b;
  });

  it('mês vai na query; ajuste e feriado usam as rotas do contrato', async () => {
    const m = repositorio.mes('v1', '2026-12');
    const reqM = http.expectOne((r) => r.url === '/ponto/v1');
    expect(reqM.request.params.get('mes')).toBe('2026-12');
    reqM.flush({});
    await m;

    const a = repositorio.apagarAjuste('v1', 'a1');
    const reqA = http.expectOne('/ponto/v1/banco-horas/ajustes/a1');
    expect(reqA.request.method).toBe('DELETE');
    reqA.flush(null);
    await a;

    const f = repositorio.criarFeriado({ dia: '2026-12-25', nome: 'Natal' });
    const reqF = http.expectOne('/ponto/feriados');
    expect(reqF.request.method).toBe('POST');
    expect(reqF.request.body).toEqual({ dia: '2026-12-25', nome: 'Natal' });
    reqF.flush({});
    await f;
  });
});
