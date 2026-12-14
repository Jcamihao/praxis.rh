import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioAsos } from '../aplicacao/repositorio-asos';
import { RepositorioAsosHttp } from './repositorio-asos.http';

function preparar(): {
  repositorio: RepositorioAsos;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RepositorioAsos, useClass: RepositorioAsosHttp },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioAsos),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioAsosHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista com vínculo, tipo e janela na query', async () => {
    const pendente = ctx.repositorio.listar({
      vinculoId: 'v1',
      tipo: 'PERIODICO',
      janela: '30',
    });
    const req = ctx.http.expectOne((r) => r.url === '/dp/asos');
    expect(req.request.params.get('vinculoId')).toBe('v1');
    expect(req.request.params.get('tipo')).toBe('PERIODICO');
    expect(req.request.params.get('janela')).toBe('30');
    req.flush({ itens: [], ilegiveis: 0 });
    await pendente;
  });

  it('obtém por id e registra com o corpo do ASO', async () => {
    const obter = ctx.repositorio.obter('x1');
    ctx.http
      .expectOne('/dp/asos/x1')
      .flush({ id: 'x1', observacao: null, arquivoId: null });
    expect(await obter).toEqual({
      id: 'x1',
      observacao: null,
      arquivoId: null,
    });

    const registrar = ctx.repositorio.registrar({
      vinculoId: 'v1',
      tipo: 'ADMISSIONAL',
      realizadaEm: '2026-12-01',
      resultado: 'APTO',
      emissor: 'Dr. X',
    });
    const req = ctx.http.expectOne('/dp/asos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).not.toHaveProperty('corrigindoId');
    req.flush({ id: 'x2' });
    await registrar;
  });

  it('anexa em JSON base64 e baixa o anexo como blob', async () => {
    const anexar = ctx.repositorio.anexar('x1', 'Zm9v');
    const post = ctx.http.expectOne('/dp/asos/x1/anexo');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ conteudoBase64: 'Zm9v' });
    post.flush({ arquivoId: 'f1' });
    expect(await anexar).toEqual({ arquivoId: 'f1' });

    const baixar = ctx.repositorio.baixarAnexo('x1');
    const get = ctx.http.expectOne('/dp/asos/x1/anexo');
    expect(get.request.method).toBe('GET');
    expect(get.request.responseType).toBe('blob');
    const arquivo = new Blob(['pdf']);
    get.flush(arquivo);
    expect(await baixar).toBe(arquivo);
  });

  it('situação da assinatura é GET; assinar manda o hash no corpo', async () => {
    const situacao = ctx.repositorio.situacaoAssinatura('x1');
    ctx.http
      .expectOne('/dp/asos/x1/assinatura')
      .flush({ hashAtual: 'h', assinatura: null });
    expect(await situacao).toEqual({ hashAtual: 'h', assinatura: null });

    const assinar = ctx.repositorio.assinar('x1', 'h');
    const req = ctx.http.expectOne('/dp/asos/x1/assinar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ hashConteudo: 'h' });
    req.flush({ id: 's1' });
    await assinar;
  });
});
