import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioLembretes } from '../aplicacao/repositorio-lembretes';
import { RepositorioLembretesHttp } from './repositorio-lembretes.http';

describe('RepositorioLembretesHttp', () => {
  let repositorio: RepositorioLembretes;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioLembretes, useClass: RepositorioLembretesHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioLembretes);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista abertos pela query situacao e devolve os itens', async () => {
    const pedido = repositorio.listar('ABERTOS');
    const req = http.expectOne((r) => r.url === '/lembretes');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('situacao')).toBe('ABERTOS');
    req.flush({ itens: [{ id: 'l1' }] });
    expect(await pedido).toEqual([{ id: 'l1' }]);
  });

  it('cria com POST em /lembretes', async () => {
    const pedido = repositorio.criar({
      titulo: 'Cobrar RG',
      venceEm: '2026-12-10',
    });
    const req = http.expectOne('/lembretes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      titulo: 'Cobrar RG',
      venceEm: '2026-12-10',
    });
    req.flush({ id: 'l1' });
    await pedido;
  });

  it('edita com PATCH em /lembretes/:id', async () => {
    const pedido = repositorio.editar('l1', {
      titulo: 'Novo',
      venceEm: '2026-12-11',
    });
    const req = http.expectOne('/lembretes/l1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ titulo: 'Novo', venceEm: '2026-12-11' });
    req.flush({ id: 'l1' });
    await pedido;
  });

  it('concluir e reabrir são POST; apagar é DELETE', async () => {
    const c = repositorio.concluir('l1');
    const rc = http.expectOne('/lembretes/l1/concluir');
    expect(rc.request.method).toBe('POST');
    rc.flush({ id: 'l1' });
    await c;

    const r = repositorio.reabrir('l1');
    const rr = http.expectOne('/lembretes/l1/reabrir');
    expect(rr.request.method).toBe('POST');
    rr.flush({ id: 'l1' });
    await r;

    const a = repositorio.apagar('l1');
    const ra = http.expectOne('/lembretes/l1');
    expect(ra.request.method).toBe('DELETE');
    ra.flush(null, { status: 204, statusText: 'No Content' });
    await a;
  });
});
