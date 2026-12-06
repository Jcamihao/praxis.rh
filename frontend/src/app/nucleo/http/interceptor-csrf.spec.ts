import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { interceptorCsrf } from './interceptor-csrf';

describe('interceptorCsrf', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  const expirar = (nome: string) => {
    document.cookie = `${nome}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorCsrf])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    document.cookie = 'praxis_rh_csrf=token-abc';
  });

  afterEach(() => {
    httpMock.verify();
    expirar('praxis_rh_csrf');
  });

  it('GET nunca leva o cabeçalho, mas sempre leva os cookies', () => {
    http.get('/admissoes').subscribe();

    const req = httpMock.expectOne('/admissoes');
    expect(req.request.headers.has('x-csrf-token')).toBe(false);
    expect(req.request.withCredentials).toBe(true);
    req.flush({});
  });

  it('POST, PUT, PATCH e DELETE levam o token do cookie', () => {
    http.post('/a', {}).subscribe();
    http.put('/b', {}).subscribe();
    http.patch('/c', {}).subscribe();
    http.delete('/d').subscribe();

    for (const url of ['/a', '/b', '/c', '/d']) {
      const req = httpMock.expectOne(url);
      expect(req.request.headers.get('x-csrf-token')).toBe('token-abc');
      expect(req.request.withCredentials).toBe(true);
      req.flush({});
    }
  });

  it('rota pública não leva cookies nem x-csrf-token, nem em leitura nem em escrita', () => {
    http.get('/publico/admissao').subscribe();
    http.put('/publico/admissao/dados', {}).subscribe();

    for (const url of ['/publico/admissao', '/publico/admissao/dados']) {
      const req = httpMock.expectOne(url);
      expect(req.request.headers.has('x-csrf-token')).toBe(false);
      expect(req.request.withCredentials).toBe(false);
      req.flush({});
    }
  });

  it('escrita sem o cookie não inventa cabeçalho', () => {
    expirar('praxis_rh_csrf');

    http.post('/a', {}).subscribe();

    const req = httpMock.expectOne('/a');
    expect(req.request.headers.has('x-csrf-token')).toBe(false);
    req.flush({});
  });
});
