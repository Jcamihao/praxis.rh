import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioConvite } from '../aplicacao/repositorio-convite';
import { RepositorioConviteHttp } from './repositorio-convite.http';

describe('RepositorioConviteHttp', () => {
  let repositorio: RepositorioConvite;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioConvite, useClass: RepositorioConviteHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioConvite);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('aceita com POST em /publico/convite/aceitar e corpo exato', async () => {
    const pedido = repositorio.aceitar('tok-1', 'senha-nova-1');
    const req = http.expectOne('/publico/convite/aceitar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'tok-1', senha: 'senha-nova-1' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await pedido;
  });
});
