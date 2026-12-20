import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioFolha } from '../aplicacao/repositorio-folha';
import { RepositorioFolhaHttp } from './repositorio-folha.http';

describe('RepositorioFolhaHttp', () => {
  let repositorio: RepositorioFolha;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioFolha, useClass: RepositorioFolhaHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioFolha);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista competências por empresa e ano na query', async () => {
    const pendente = repositorio.listarCompetencias('e1', 2026);
    const req = http.expectOne((r) => r.url === '/folha/competencias');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    expect(req.request.params.get('ano')).toBe('2026');
    req.flush({ itens: [{ id: 'c1' }] });
    expect(await pendente).toEqual([{ id: 'c1' }]);
  });

  it('abrir competência manda ano e mês no corpo', async () => {
    const pendente = repositorio.abrirCompetencia('e1', 2026, 12);
    const req = http.expectOne('/folha/competencias');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      empresaClienteId: 'e1',
      ano: 2026,
      mes: 12,
    });
    req.flush({ id: 'c12' });
    await pendente;
  });

  it('consolidar, calcular e fechar são POST na rota da competência', async () => {
    const consolidar = repositorio.consolidar('c1');
    http.expectOne('/folha/competencias/c1/consolidar').flush({});
    await consolidar;
    const calcular = repositorio.calcular('c1');
    http
      .expectOne('/folha/competencias/c1/calcular')
      .flush({ linhas: 2, recalculei: false });
    await calcular;
    const fechar = repositorio.fechar('c1');
    http.expectOne('/folha/competencias/c1/fechar').flush({});
    await fechar;
  });

  it('holerite em PDF pede formato=pdf e devolve blob', async () => {
    const pendente = repositorio.holeritePdf('l1');
    const req = http.expectOne((r) => r.url === '/folha/linhas/l1/holerite');
    expect(req.request.params.get('formato')).toBe('pdf');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF']));
    expect(await pendente).toBeInstanceOf(Blob);
  });

  it('reabrir manda o motivo no corpo', async () => {
    const pendente = repositorio.reabrir('c1', 'Erro no cálculo do mês');
    const req = http.expectOne('/folha/competencias/c1/reabrir');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'Erro no cálculo do mês' });
    req.flush({ id: 'c1', estado: 'CALCULADA' });
    await pendente;
  });

  it('lançar adiantamento manda vínculo e valor em centavos', async () => {
    const pendente = repositorio.lancarAdiantamento('c1', {
      vinculoId: 'v1',
      valorCentavos: 86000,
    });
    const req = http.expectOne('/folha/competencias/c1/adiantamentos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ vinculoId: 'v1', valorCentavos: 86000 });
    req.flush({ id: 'a1' });
    await pendente;
  });

  it('lista descontos da competência na query', async () => {
    const pendente = repositorio.listarDescontos('c1');
    const req = http.expectOne((r) => r.url === '/folha/descontos');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('competenciaId')).toBe('c1');
    req.flush([{ id: 'd1' }]);
    expect(await pendente).toEqual([{ id: 'd1' }]);
  });

  it('propor desconto manda o corpo como recebido', async () => {
    const pendente = repositorio.proporDesconto({
      competenciaId: 'c1',
      vinculoId: 'v1',
      tipo: 'UNIFORME',
      valorCentavos: 2000,
      autorizacaoEm: '2026-12-01',
      autorizacaoRef: 'pasta',
    });
    const req = http.expectOne('/folha/descontos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      tipo: 'UNIFORME',
      valorCentavos: 2000,
    });
    req.flush({ id: 'd1' });
    await pendente;
  });

  it('aprovar e cancelar desconto usam a rota do id', async () => {
    const aprovar = repositorio.aprovarDesconto('d1');
    http.expectOne('/folha/descontos/d1/aprovar').flush({});
    await aprovar;
    const cancelar = repositorio.cancelarDesconto('d1');
    http.expectOne('/folha/descontos/d1/cancelar').flush({});
    await cancelar;
  });
});
