import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioDocumentosVencendo } from '../aplicacao/repositorio-documentos-vencendo';
import { RepositorioDocumentosVencendoHttp } from './repositorio-documentos-vencendo.http';

describe('RepositorioDocumentosVencendoHttp', () => {
  let repositorio: RepositorioDocumentosVencendo;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RepositorioDocumentosVencendo,
          useClass: RepositorioDocumentosVencendoHttp,
        },
      ],
    });
    repositorio = TestBed.inject(RepositorioDocumentosVencendo);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('manda o filtro de dias na query e lê o formato do backend', async () => {
    const pendente = repositorio.listar(30);
    const req = http.expectOne(
      (r) => r.url === '/pessoas/vencendo' && r.params.get('dias') === '30',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      dias: 30,
      total: 1,
      truncado: false,
      itens: [
        {
          vinculoId: 'v1',
          pessoaId: 'p1',
          pessoaNome: 'Henrique Alves',
          empresaClienteId: 'e1',
          empresaNome: 'Acme Pessoas Ltda',
          documentoId: 'd1',
          tipo: 'CNH',
          validade: '2026-12-18',
          diasRestantes: 1,
          situacao: 'A_VENCER',
        },
      ],
    });
    const lista = await pendente;
    expect(lista.itens[0].situacao).toBe('A_VENCER');
  });
});
