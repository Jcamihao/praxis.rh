import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AdmissaoPainel } from '../dominio/admissao-painel';
import { RepositorioAdmissoes } from '../aplicacao/repositorio-admissoes';
import { RepositorioAdmissoesHttp } from './repositorio-admissoes.http';

describe('RepositorioAdmissoesHttp', () => {
  const item: AdmissaoPainel = {
    id: 'a1',
    empresaNome: 'Acme Ltda',
    pessoaNome: 'Maria Teste',
    cargo: 'Auxiliar',
    dataInicio: '2026-12-15',
    status: 'AGUARDANDO_CANDIDATO',
    diasAteInicio: 12,
    pendentes: 1,
    paraConferir: 0,
  };
  let repositorio: RepositorioAdmissoes;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioAdmissoes, useClass: RepositorioAdmissoesHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioAdmissoes);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('listar manda status, pagina e limite como query', async () => {
    const promise = repositorio.listar({
      status: 'EM_CONFERENCIA',
      pagina: 2,
      limite: 20,
    });

    const req = httpMock.expectOne(
      (r) =>
        r.url === '/admissoes' &&
        r.params.get('status') === 'EM_CONFERENCIA' &&
        r.params.get('pagina') === '2' &&
        r.params.get('limite') === '20',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ itens: [item], total: 21 });

    await expect(promise).resolves.toEqual({ itens: [item], total: 21 });
  });

  it('listar sem status não manda o parâmetro', async () => {
    const promise = repositorio.listar({ pagina: 1, limite: 20 });

    const req = httpMock.expectOne(
      (r) => r.url === '/admissoes' && !r.params.has('status'),
    );
    req.flush({ itens: [], total: 0 });

    await expect(promise).resolves.toEqual({ itens: [], total: 0 });
  });

  it('buscar manda o termo no corpo do POST (nunca na URL)', async () => {
    const promise = repositorio.buscar({
      termo: 'josé',
      status: 'AGUARDANDO_CANDIDATO',
      pagina: 1,
      limite: 20,
    });

    const req = httpMock.expectOne('/admissoes/buscar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      termo: 'josé',
      status: 'AGUARDANDO_CANDIDATO',
      pagina: 1,
      limite: 20,
    });
    req.flush({ itens: [item], total: 1, limitado: true });

    await expect(promise).resolves.toEqual({
      itens: [item],
      total: 1,
      limitado: true,
    });
  });

  it('criar devolve o token cru da resposta 201', async () => {
    const promise = repositorio.criar({
      empresaClienteId: 'e1',
      pessoaId: 'p1',
      cargo: 'Auxiliar',
      dataInicio: '2026-12-15',
    });

    const req = httpMock.expectOne('/admissoes');
    expect(req.request.method).toBe('POST');
    req.flush({
      id: 'a9',
      token: 'TOKEN',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });

    await expect(promise).resolves.toEqual({
      id: 'a9',
      token: 'TOKEN',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });
  });
});
