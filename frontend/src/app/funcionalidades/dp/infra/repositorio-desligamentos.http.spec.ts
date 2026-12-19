import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioDesligamentosHttp } from './repositorio-desligamentos.http';

describe('RepositorioDesligamentosHttp', () => {
  let repositorio: RepositorioDesligamentosHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RepositorioDesligamentosHttp,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    repositorio = TestBed.inject(RepositorioDesligamentosHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista o painel pela empresa no parâmetro empresaId', async () => {
    const promessa = repositorio.listarPainel('e1');
    const req = http.expectOne((r) => r.url === '/dp/desligamentos');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('empresaId')).toBe('e1');
    req.flush({ itens: [], truncado: false });
    await expect(promessa).resolves.toEqual({ itens: [], truncado: false });
  });

  it('manda o motivo no corpo do PUT de motivo', () => {
    void repositorio.definirMotivo('v1', 'JUSTA_CAUSA');
    const req = http.expectOne('/dp/desligamentos/v1/motivo');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ motivo: 'JUSTA_CAUSA' });
    req.flush({});
  });

  it('limpar pagamento manda pagoEm null', () => {
    void repositorio.definirPagamento('v1', null);
    const req = http.expectOne('/dp/desligamentos/v1/pagamento');
    expect(req.request.body).toEqual({ pagoEm: null });
    req.flush({});
  });

  it('dossiê devolve o blob com o nome do cabeçalho', async () => {
    const promessa = repositorio.baixarDossie('v1');
    const req = http.expectOne('/dp/desligamentos/v1/dossie');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a;b']), {
      headers: {
        'Content-Disposition': 'attachment; filename="dossie-v1.csv"',
      },
    });
    const arquivo = await promessa;
    expect(arquivo.nomeArquivo).toBe('dossie-v1.csv');
    expect(arquivo.conteudo).toBeInstanceOf(Blob);
  });

  it('dossiê com 429 rejeita com o status', async () => {
    const promessa = repositorio.baixarDossie('v1');
    http
      .expectOne('/dp/desligamentos/v1/dossie')
      .flush(new Blob(['{}']), { status: 429, statusText: 'Too Many' });
    await expect(promessa).rejects.toMatchObject({ status: 429 });
  });
});
