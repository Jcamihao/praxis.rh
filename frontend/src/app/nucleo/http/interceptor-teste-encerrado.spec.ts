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
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { RepositorioSessaoHttp } from '../../funcionalidades/auth/infra/repositorio-sessao.http';
import { exigeSessao } from '../../funcionalidades/auth/apresentacao/guardas';
import { firstValueFrom } from 'rxjs';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { interceptorTesteEncerrado } from './interceptor-teste-encerrado';

const corpoTeste = { codigo: 'TESTE_ENCERRADO', message: 'teste encerrado' };

describe('interceptorTesteEncerrado', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorTesteEncerrado])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    TestBed.inject(SessaoStore).definir({
      id: 'u1',
      nome: 'Ana',
      email: 'ana@escritorio.com',
      papel: 'ADMIN',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: ['PESSOAS'],
    });
  });

  const falhar = (url: string, status: number, body: object) => {
    const chamada = firstValueFrom(http.get(url)).catch(
      (erro: unknown) => erro,
    );
    httpMock.expectOne(url).flush(body, { status, statusText: 'erro' });
    return chamada;
  };

  it('402 TESTE_ENCERRADO numa chamada autenticada limpa a sessão e leva à tela própria', async () => {
    const erro = await falhar('/admissoes', 402, corpoTeste);
    expect(erro).toMatchObject({ status: 402 });
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
    expect(irPara).toHaveBeenCalledTimes(1);
    expect(irPara).toHaveBeenCalledWith(['/teste-encerrado']);
  });

  it('várias chamadas simultâneas com 402 navegam uma vez só', async () => {
    const chamadas = ['/admissoes', '/pessoas', '/lembretes'].map((url) =>
      firstValueFrom(http.get(url)).catch((erro: unknown) => erro),
    );
    for (const url of ['/admissoes', '/pessoas', '/lembretes']) {
      httpMock
        .expectOne(url)
        .flush(corpoTeste, { status: 402, statusText: 'x' });
    }
    await Promise.all(chamadas);
    expect(irPara).toHaveBeenCalledTimes(1);
  });

  it('depois que a navegação termina, um novo 402 pode navegar de novo', async () => {
    await falhar('/admissoes', 402, corpoTeste);
    await Promise.resolve();
    await falhar('/pessoas', 402, corpoTeste);
    expect(irPara).toHaveBeenCalledTimes(2);
  });

  it('402 de outro código não redireciona', async () => {
    await falhar('/admissoes', 402, { codigo: 'OUTRO', message: 'x' });
    expect(irPara).not.toHaveBeenCalled();
  });

  it('402 sem corpo com código não redireciona', async () => {
    await falhar('/admissoes', 402, { message: 'teste encerrado' });
    expect(irPara).not.toHaveBeenCalled();
  });

  it('402 no login fica com a tela de login e não redireciona', async () => {
    await falhar('/auth/login', 402, corpoTeste);
    expect(irPara).not.toHaveBeenCalled();
  });

  it('402 na renovação não redireciona por aqui', async () => {
    await falhar('/auth/renovar', 402, corpoTeste);
    expect(irPara).not.toHaveBeenCalled();
  });

  it('402 em rota pública não redireciona', async () => {
    await falhar('/publico/convite/aceitar', 402, corpoTeste);
    expect(irPara).not.toHaveBeenCalled();
  });

  it('já na tela de teste encerrado não navega de novo (sem laço)', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(
      '/teste-encerrado',
    );
    await falhar('/auth/sair', 402, corpoTeste);
    expect(irPara).not.toHaveBeenCalled();
  });
});

@Component({ template: '' })
class TelaFalsa {}

describe('interceptorTesteEncerrado com a guarda de sessão real', () => {
  it('402 em /auth/eu ao abrir o painel termina na tela de teste encerrado, não no login', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorTesteEncerrado])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: TelaFalsa },
          { path: 'teste-encerrado', component: TelaFalsa },
          { path: 'inicio', component: TelaFalsa, canActivate: [exigeSessao] },
        ]),
        { provide: RepositorioSessao, useClass: RepositorioSessaoHttp },
      ],
    });
    const router = TestBed.inject(Router);
    const httpMock = TestBed.inject(HttpTestingController);

    const navegacao = router.navigateByUrl('/inicio');
    const pedido = await vi.waitFor(() => httpMock.expectOne('/auth/eu'));
    pedido.flush(corpoTeste, { status: 402, statusText: 'x' });
    await navegacao.catch(() => false);
    await vi.waitFor(() => expect(router.url).toBe('/teste-encerrado'));
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
  });
});
