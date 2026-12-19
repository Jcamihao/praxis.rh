import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioPendenciasDp } from '../aplicacao/repositorio-pendencias-dp';
import { RepositorioPendenciasDpHttp } from './repositorio-pendencias-dp.http';

function preparar(): {
  repositorio: RepositorioPendenciasDp;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: RepositorioPendenciasDp,
        useClass: RepositorioPendenciasDpHttp,
      },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioPendenciasDp),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioPendenciasDpHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista pelo estado na query; dados nulos da pendência chegam como null', async () => {
    const pendente = ctx.repositorio.listar('SUGERIDA');
    const req = ctx.http.expectOne((r) => r.url === '/lembretes/sugeridos');
    expect(req.request.params.get('estado')).toBe('SUGERIDA');
    req.flush([
      { id: 'p1', pessoaId: null, lembreteId: null, decididoEm: null },
    ]);
    expect(await pendente).toEqual({
      itens: [{ id: 'p1', pessoaId: null, lembreteId: null, decididoEm: null }],
      ilegiveis: 0,
    });
  });

  it('lê itens e ilegíveis quando o servidor devolve o objeto com total', async () => {
    const pendente = ctx.repositorio.listar('SUGERIDA');
    ctx.http
      .expectOne((r) => r.url === '/lembretes/sugeridos')
      .flush({ itens: [{ id: 'p2' }], total: 1, ilegiveis: 3 });
    expect(await pendente).toEqual({ itens: [{ id: 'p2' }], ilegiveis: 3 });
  });

  it('aceitar e dispensar são POST sem corpo na rota da pendência', async () => {
    const aceitar = ctx.repositorio.aceitar('p1');
    const post = ctx.http.expectOne('/lembretes/sugeridos/p1/aceitar');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toBeNull();
    post.flush({ pendenciaId: 'p1', estado: 'ACEITA' });
    await aceitar;

    const dispensar = ctx.repositorio.dispensar('p1');
    ctx.http
      .expectOne('/lembretes/sugeridos/p1/dispensar')
      .flush({ pendenciaId: 'p1', estado: 'DISPENSADA' });
    await dispensar;
  });
});
