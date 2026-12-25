import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioFeriasColetivas } from '../aplicacao/repositorio-ferias-coletivas';
import type { FeriasColetivaDto } from '../dominio/ferias-coletivas';
import { RepositorioFeriasColetivasHttp } from './repositorio-ferias-coletivas.http';

const campanha = (id: string): FeriasColetivaDto => ({
  id,
  empresaClienteId: 'e1',
  inicio: '2027-01-04',
  fim: '2027-01-15',
  situacao: 'PLANEJADA',
  avisoMinisterioEm: null,
  avisoSindicatoEm: null,
  avisoLocalEm: null,
  criadoEm: '2026-12-01T10:00:00Z',
  aplicadoEm: null,
  canceladoEm: null,
});

describe('RepositorioFeriasColetivasHttp', () => {
  let repositorio: RepositorioFeriasColetivas;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioFeriasColetivas,
          useClass: RepositorioFeriasColetivasHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioFeriasColetivas);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista pelos dois query params obrigatórios e devolve os itens', async () => {
    const pendente = repositorio.listar('e1', '2027');
    const req = http.expectOne((r) => r.url === '/ferias-coletivas');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    expect(req.request.params.get('ano')).toBe('2027');
    req.flush({ itens: [campanha('c1')] });
    expect(await pendente).toEqual([campanha('c1')]);
  });

  it('obtém a prévia por id', async () => {
    const pendente = repositorio.obter('c1');
    const req = http.expectOne('/ferias-coletivas/c1');
    expect(req.request.method).toBe('GET');
    req.flush({ ...campanha('c1'), prazoAviso: '2026-12-20' });
    expect(await pendente).toMatchObject({
      id: 'c1',
      prazoAviso: '2026-12-20',
    });
  });

  it('criar é POST /ferias-coletivas com o corpo do contrato', async () => {
    const nova = {
      empresaClienteId: 'e1',
      inicio: '2027-01-04',
      fim: '2027-01-15',
    };
    const pendente = repositorio.criar(nova);
    const req = http.expectOne('/ferias-coletivas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(nova);
    req.flush(campanha('c1'));
    expect(await pendente).toEqual(campanha('c1'));
  });

  it('criar propaga o 409 do limite anual com a mensagem do contrato', async () => {
    const pendente = repositorio.criar({
      empresaClienteId: 'e1',
      inicio: '2027-07-01',
      fim: '2027-07-14',
    });
    const req = http.expectOne('/ferias-coletivas');
    req.flush(
      { message: 'limite de 2 periodos coletivos por ano civil atingido' },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(pendente).rejects.toMatchObject({ status: 409 });
  });

  it('registrar aviso é POST com destinatario e em', async () => {
    const pendente = repositorio.registrarAviso(
      'c1',
      'SINDICATO',
      '2026-12-10',
    );
    const req = http.expectOne('/ferias-coletivas/c1/avisos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      destinatario: 'SINDICATO',
      em: '2026-12-10',
    });
    req.flush({ ...campanha('c1'), avisoSindicatoEm: '2026-12-10' });
    expect(await pendente).toMatchObject({ avisoSindicatoEm: '2026-12-10' });
  });

  it('aplicar é POST sem corpo e devolve o recibo', async () => {
    const pendente = repositorio.aplicar('c1');
    const req = http.expectOne('/ferias-coletivas/c1/aplicar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush({
      id: 'c1',
      situacao: 'APLICADA',
      criadas: 12,
      proporcionais: 3,
      comConflito: 1,
      inelegiveis: 2,
      pendencias: [
        { destinatario: 'LOCAL', situacao: 'FALTA', prazo: '2026-12-20' },
      ],
    });
    expect(await pendente).toMatchObject({
      criadas: 12,
      pendencias: [{ destinatario: 'LOCAL', situacao: 'FALTA' }],
    });
  });

  it('cancelar é POST sem corpo e devolve os contadores do cancelamento', async () => {
    const pendente = repositorio.cancelar('c1');
    const req = http.expectOne('/ferias-coletivas/c1/cancelar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush({
      ...campanha('c1'),
      ausenciasCanceladas: 5,
      ausenciasRegistradas: 2,
    });
    expect(await pendente).toMatchObject({
      ausenciasCanceladas: 5,
      ausenciasRegistradas: 2,
    });
  });
});
