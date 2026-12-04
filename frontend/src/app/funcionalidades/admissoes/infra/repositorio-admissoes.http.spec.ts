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

  it('detalhe faz GET na rota da admissão', async () => {
    const promise = repositorio.detalhe('a1');
    const req = httpMock.expectOne('/admissoes/a1');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'a1' });
    await expect(promise).resolves.toEqual({ id: 'a1' });
  });

  it('aprovar e marcar ilegível fazem POST sem corpo na rota do documento', async () => {
    const aprovado = repositorio.aprovarDocumento('a1', 'd1');
    const reqAprovar = httpMock.expectOne(
      '/admissoes/a1/documentos/d1/aprovar',
    );
    expect(reqAprovar.request.method).toBe('POST');
    expect(reqAprovar.request.body).toBeNull();
    reqAprovar.flush({ id: 'a1' });
    await expect(aprovado).resolves.toEqual({ id: 'a1' });

    const ilegivel = repositorio.marcarDocumentoIlegivel('a1', 'd1');
    const reqIlegivel = httpMock.expectOne(
      '/admissoes/a1/documentos/d1/ilegivel',
    );
    expect(reqIlegivel.request.method).toBe('POST');
    reqIlegivel.flush({ id: 'a1' });
    await ilegivel;
  });

  it('baixar documento pede o arquivo como blob', async () => {
    const promise = repositorio.baixarDocumento('a1', 'd1');
    const req = httpMock.expectOne('/admissoes/a1/documentos/d1/arquivo');
    expect(req.request.responseType).toBe('blob');
    const arquivo = new Blob(['pdf']);
    req.flush(arquivo);
    await expect(promise).resolves.toBe(arquivo);
  });

  it('gerar novo link e cancelar fazem POST nas rotas da admissão', async () => {
    const link = repositorio.gerarNovoLink('a1');
    const reqLink = httpMock.expectOne('/admissoes/a1/link');
    expect(reqLink.request.method).toBe('POST');
    reqLink.flush({ token: 'T', linkExpiraEm: '2026-12-08T12:00:00.000Z' });
    await expect(link).resolves.toEqual({
      token: 'T',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });

    const cancelada = repositorio.cancelar('a1');
    const reqCancelar = httpMock.expectOne('/admissoes/a1/cancelar');
    expect(reqCancelar.request.method).toBe('POST');
    reqCancelar.flush({ id: 'a1', status: 'CANCELADA' });
    await cancelada;
  });

  it('exportar lê o nome do CSV do cabeçalho da API', async () => {
    const promise = repositorio.exportar('a1');
    const req = httpMock.expectOne('/admissoes/a1/exportar');
    expect(req.request.method).toBe('POST');
    expect(req.request.responseType).toBe('blob');
    const csv = new Blob(['csv']);
    req.flush(csv, {
      headers: {
        'Content-Disposition': 'attachment; filename="admissao-a1.csv"',
      },
    });

    await expect(promise).resolves.toEqual({
      conteudo: csv,
      nomeArquivo: 'admissao-a1.csv',
    });
  });

  it('exportar sem cabeçalho usa o nome padrão do contrato', async () => {
    const promise = repositorio.exportar('a1');
    httpMock.expectOne('/admissoes/a1/exportar').flush(new Blob(['csv']));

    await expect(promise).resolves.toMatchObject({
      nomeArquivo: 'admissao-a1.csv',
    });
  });
});
