import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioValidadeDocumento } from '../aplicacao/repositorio-validade-documento';
import { RepositorioValidadeDocumentoHttp } from './repositorio-validade-documento.http';

describe('RepositorioValidadeDocumentoHttp', () => {
  let repositorio: RepositorioValidadeDocumento;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioValidadeDocumento,
          useClass: RepositorioValidadeDocumentoHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioValidadeDocumento);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('PATCH na rota da validade com o corpo { validade } (null limpa)', async () => {
    const pendente = repositorio.definir('a1', 'd1', null);
    const req = http.expectOne('/admissoes/a1/documentos/d1/validade');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ validade: null });
    req.flush({
      documentoId: 'd1',
      tipo: 'CNH',
      validade: null,
      diasRestantes: null,
      situacao: null,
    });
    expect((await pendente).documentoId).toBe('d1');
  });
});
