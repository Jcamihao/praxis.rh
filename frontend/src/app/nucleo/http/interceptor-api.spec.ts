import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
  type HttpInterceptorFn,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { interceptorApi } from './interceptor-api';
import { interceptorCsrf } from './interceptor-csrf';

describe('interceptorApi', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  const configurar = (...interceptors: HttpInterceptorFn[]) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(interceptors)),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  };

  afterEach(() => httpMock.verify());

  it('prefixa caminho absoluto do site com /api', () => {
    configurar(interceptorApi);

    http.get('/ponto/hoje').subscribe();

    httpMock.expectOne('/api/ponto/hoje').flush({});
  });

  it('mantém URL que já começa com /api/', () => {
    configurar(interceptorApi);

    http.get('/api/x').subscribe();

    httpMock.expectOne('/api/x').flush({});
  });

  it('prefixa /apiary: só /api/ conta como prefixo', () => {
    configurar(interceptorApi);

    http.get('/apiary').subscribe();

    httpMock.expectOne('/api/apiary').flush({});
  });

  it.each([
    'https://x',
    'http://x/y',
    '//cdn.x/y',
    'assets/x.json',
    'data:text/plain;base64,QQ==',
    'blob:http://x/uuid',
  ])('deixa %s intacta', (url) => {
    configurar(interceptorApi);

    http.get(url).subscribe();

    httpMock.expectOne(url).flush({});
  });

  it('preserva método, corpo, params e headers', () => {
    configurar(interceptorApi);

    http
      .put(
        '/admissoes/a1',
        { campo: 1 },
        { params: { q: 'z' }, headers: { 'x-teste': 'sim' } },
      )
      .subscribe();

    const req = httpMock.expectOne('/api/admissoes/a1?q=z');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ campo: 1 });
    expect(req.request.headers.get('x-teste')).toBe('sim');
    req.flush({});
  });

  it('interceptores anteriores na cadeia veem a URL original', () => {
    const vistas: string[] = [];
    const espiao: HttpInterceptorFn = (req, next) => {
      vistas.push(req.url);
      return next(req);
    };
    configurar(espiao, interceptorCsrf, interceptorApi);

    http.post('/auth/renovar', {}).subscribe();

    httpMock.expectOne('/api/auth/renovar').flush({});
    expect(vistas).toEqual(['/auth/renovar']);
  });
});
