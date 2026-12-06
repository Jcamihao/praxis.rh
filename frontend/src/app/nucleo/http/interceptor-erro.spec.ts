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
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ErroApi } from './erro-api';
import { interceptorErro } from './interceptor-erro';

describe('interceptorErro', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorErro])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('429 chega ao chamador como ErroApi com espera', async () => {
    const chamada = firstValueFrom(
      TestBed.inject(HttpClient).post('/admissoes/1/exportar', null),
    );
    http.expectOne('/admissoes/1/exportar').flush(
      { message: 'Muitas tentativas. Tente mais tarde.' },
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: { 'Retry-After': '30' },
      },
    );

    await expect(chamada).rejects.toEqual({
      status: 429,
      mensagem: 'Muitas tentativas. Tente mais tarde.',
      retryAfterSegundos: 30,
    } satisfies ErroApi);
  });

  it('falha de rede chega como ErroApi status 0', async () => {
    const chamada = firstValueFrom(
      TestBed.inject(HttpClient).get('/admissoes'),
    );
    http.expectOne('/admissoes').error(new ErrorEvent('network error'));

    await expect(chamada).rejects.toEqual({
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    });
  });
});
