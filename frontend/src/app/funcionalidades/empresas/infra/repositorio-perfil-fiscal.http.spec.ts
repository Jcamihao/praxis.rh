import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPerfilFiscal } from '../aplicacao/repositorio-perfil-fiscal';
import { RepositorioPerfilFiscalHttp } from './repositorio-perfil-fiscal.http';

describe('RepositorioPerfilFiscalHttp', () => {
  let repositorio: RepositorioPerfilFiscal;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioPerfilFiscal,
          useClass: RepositorioPerfilFiscalHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioPerfilFiscal);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('salvar faz PUT em perfil-contabil com o corpo completo', async () => {
    const corpo = {
      regimeTributario: 'SIMPLES' as const,
      grauRisco: 1 as const,
      fap: null,
      convencaoPadraoId: null,
    };
    const promise = repositorio.salvar('e1', corpo);

    const req = httpMock.expectOne('/empresas/e1/perfil-contabil');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(corpo);
    req.flush(corpo);
    await expect(promise).resolves.toEqual(corpo);
    httpMock.verify();
  });
});
