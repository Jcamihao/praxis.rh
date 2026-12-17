import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioVinculos } from '../aplicacao/repositorio-vinculos';
import { RepositorioVinculosHttp } from './repositorio-vinculos.http';

describe('RepositorioVinculosHttp', () => {
  let repositorio: RepositorioVinculos;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioVinculos, useClass: RepositorioVinculosHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioVinculos);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('histórico lê a rota do vínculo no formato do backend (mais antigo primeiro)', async () => {
    const pendente = repositorio.historico('v1');
    const req = http.expectOne('/vinculos/v1/historico');
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 'a1',
        campo: 'AREA',
        valorAnterior: 'Marketing',
        valorNovo: 'Comercial',
        vigenteDesde: '2025-04-01',
        criadoEm: '2025-03-25T12:00:00.000Z',
      },
    ]);
    const lista = await pendente;
    expect(lista[0].campo).toBe('AREA');
  });

  it('estabilidade devolve emEstabilidade e as janelas', async () => {
    const pendente = repositorio.estabilidade('v1');
    http.expectOne('/vinculos/v1/estabilidade').flush({
      emEstabilidade: true,
      janelas: [
        {
          inicio: '2026-06-01',
          fim: '2026-06-30',
          estabilidadeAte: '2027-03-07',
        },
      ],
    });
    expect((await pendente).janelas[0].estabilidadeAte).toBe('2027-03-07');
  });

  it('exceções mandam o motivo só na resposta; o adaptador não guarda nada', async () => {
    const pendente = repositorio.excecoes('v1');
    http.expectOne('/vinculos/v1/excecoes').flush([
      {
        id: 'e1',
        tipo: 'ESTABILIDADE_MATERNIDADE',
        motivo: null,
        ilegivel: true,
        dataDesligamento: '2026-02-01',
        janelaFim: '2026-07-07',
        criadoPorId: 'u1',
        criadoEm: '2026-02-02T13:00:00.000Z',
      },
    ]);
    const lista = await pendente;
    expect(lista[0].ilegivel).toBe(true);
    expect(lista[0].motivo).toBeNull();
  });

  it('como era neste dia manda a data na query', async () => {
    const pendente = repositorio.naData('v1', '2026-03-07');
    const req = http.expectOne(
      (r) =>
        r.url === '/vinculos/v1/na-data' &&
        r.params.get('data') === '2026-03-07',
    );
    req.flush({
      data: '2026-03-07',
      cargo: 'Pré-vendas',
      area: null,
      gestorVinculoId: null,
    });
    expect((await pendente).cargo).toBe('Pré-vendas');
  });
});
