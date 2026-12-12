import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioDecimoFolha } from '../aplicacao/repositorio-decimo-folha';
import { RepositorioDecimoFolhaHttp } from './repositorio-decimo-folha.http';

describe('RepositorioDecimoFolhaHttp', () => {
  let repositorio: RepositorioDecimoFolha;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioDecimoFolha,
          useClass: RepositorioDecimoFolhaHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioDecimoFolha);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('parcelas lançadas: GET com empresa e ano na query', async () => {
    const pendente = repositorio.parcelas('e1', 2026);
    const req = http.expectOne(
      (r) => r.url === '/folha/decimo-terceiro/parcelas',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('empresaClienteId')).toBe('e1');
    expect(req.request.params.get('ano')).toBe('2026');
    req.flush({ empresaClienteId: 'e1', ano: 2026, itens: [] });
    expect(await pendente).toEqual({
      empresaClienteId: 'e1',
      ano: 2026,
      itens: [],
    });
  });
});
