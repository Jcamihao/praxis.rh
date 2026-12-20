import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { exigeSessao } from '../../funcionalidades/auth/apresentacao/guardas';
import { TelaAssinaturaSuspensa } from '../../funcionalidades/auth/apresentacao/tela-assinatura-suspensa/tela-assinatura-suspensa';
import { RepositorioSessaoHttp } from '../../funcionalidades/auth/infra/repositorio-sessao.http';
import { interceptorAssinatura } from './interceptor-assinatura';
import { interceptorErro } from './interceptor-erro';
import { interceptorTesteEncerrado } from './interceptor-teste-encerrado';
import { interceptoSessao } from './interceptor-sessao';

@Component({ template: 'painel' })
class PainelFalso {}

@Component({ template: 'login' })
class LoginFalso {}

const LINK = 'https://pagamento.exemplo/fatura/1';

describe('fluxo de conta bloqueada com as rotas e os interceptores reais', () => {
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            interceptorErro,
            interceptorTesteEncerrado,
            interceptorAssinatura,
            interceptoSessao,
          ]),
        ),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'inicio',
            canActivate: [exigeSessao],
            component: PainelFalso,
          },
          { path: 'login', component: LoginFalso },
          { path: 'assinatura-suspensa', component: TelaAssinaturaSuspensa },
        ]),
        { provide: RepositorioSessao, useClass: RepositorioSessaoHttp },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  it('abrir o painel com a conta bloqueada vai uma vez à suspensa, sem laço nem login', async () => {
    const navegacao = router.navigateByUrl('/inicio');
    await new Promise((resolver) => setTimeout(resolver, 0));
    httpMock.expectOne('/auth/eu').flush(
      {
        codigo: 'ASSINATURA_ATRASADA',
        urlPagamento: LINK,
      },
      { status: 402, statusText: 'Payment Required' },
    );
    await navegacao;
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(router.url).toBe('/assinatura-suspensa');
    expect(router.lastSuccessfulNavigation?.extras.state).toEqual({
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: LINK,
    });
    httpMock.verify();
  });

  it('Sair na conta bloqueada chama /auth/sair, vai ao login e não pede /auth/eu', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/assinatura-suspensa');

    (
      harness.routeNativeElement?.querySelector('button.acao') as HTMLElement
    ).click();
    httpMock.expectOne('/auth/sair').flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    await new Promise((resolver) => setTimeout(resolver, 0));
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(router.url).toBe('/login');
    httpMock.verify();
  });

  it('402 de bloqueio já dentro da suspensa não navega de novo', async () => {
    await router.navigateByUrl('/assinatura-suspensa');
    const irPara = vi.spyOn(router, 'navigate');

    const chamada = firstValueFrom(
      TestBed.inject(HttpClient).get('/pessoas'),
    ).catch((erro: unknown) => erro);
    httpMock
      .expectOne('/pessoas')
      .flush(
        { codigo: 'ASSINATURA_ATRASADA', urlPagamento: LINK },
        { status: 402, statusText: 'Payment Required' },
      );
    await chamada;

    expect(irPara).not.toHaveBeenCalled();
  });

  it('várias chamadas com 402 juntas navegam uma vez só', async () => {
    await router.navigateByUrl('/login');
    const irPara = vi.spyOn(router, 'navigate');
    const http = TestBed.inject(HttpClient);

    const chamadas = ['/pessoas', '/admissoes', '/ferias'].map((url) =>
      firstValueFrom(http.get(url)).catch((erro: unknown) => erro),
    );
    for (const url of ['/pessoas', '/admissoes', '/ferias']) {
      httpMock
        .expectOne(url)
        .flush(
          { codigo: 'ASSINATURA_ATRASADA', urlPagamento: LINK },
          { status: 402, statusText: 'Payment Required' },
        );
    }
    await Promise.all(chamadas);

    expect(irPara).toHaveBeenCalledTimes(1);
  });

  it('somente leitura devolve o erro e fica na mesma tela', async () => {
    await router.navigateByUrl('/login');
    TestBed.inject(SessaoStore).limpar();
    const chamada = firstValueFrom(
      TestBed.inject(HttpClient).post('/pessoas', {}),
    ).catch((erro: unknown) => erro);
    httpMock
      .expectOne('/pessoas')
      .flush(
        { codigo: 'ASSINATURA_SOMENTE_LEITURA', urlPagamento: LINK },
        { status: 402, statusText: 'Payment Required' },
      );

    expect(await chamada).toMatchObject({
      status: 402,
      codigo: 'ASSINATURA_SOMENTE_LEITURA',
    });
    expect(router.url).toBe('/login');
  });
});
