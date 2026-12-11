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
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { interceptoSessao } from './interceptor-sessao';

describe('interceptoSessao', () => {
  const renovar = vi.fn<() => Promise<boolean>>();
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let irParaLogin: MockInstance<Router['navigate']>;

  /** Resolve a renovação pendente e deixa as microtasks correrem. */
  const drenar = () => new Promise<void>((resolver) => setTimeout(resolver, 0));

  beforeEach(() => {
    renovar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptoSessao])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { renovar } },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    irParaLogin = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  it('duas requisições com 401 ao mesmo tempo causam uma só renovação', async () => {
    let liberar!: (renovada: boolean) => void;
    renovar.mockReturnValue(new Promise((resolver) => (liberar = resolver)));

    const primeira = firstValueFrom(http.get<{ id: string }>('/admissoes'));
    const segunda = firstValueFrom(http.get<{ id: string }>('/empresas'));
    httpMock
      .expectOne('/admissoes')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    httpMock
      .expectOne('/empresas')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    expect(renovar).toHaveBeenCalledTimes(1);

    liberar(true);
    await drenar();
    httpMock.expectOne('/admissoes').flush({ id: 'a1' });
    httpMock.expectOne('/empresas').flush({ id: 'e1' });

    await expect(primeira).resolves.toEqual({ id: 'a1' });
    await expect(segunda).resolves.toEqual({ id: 'e1' });
  });

  it('renovação bem-sucedida repete a requisição uma vez', async () => {
    renovar.mockResolvedValue(true);

    const chamada = firstValueFrom(http.get<{ total: number }>('/admissoes'));
    httpMock
      .expectOne('/admissoes')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    httpMock.expectOne('/admissoes').flush({ total: 3 });

    await expect(chamada).resolves.toEqual({ total: 3 });
    expect(irParaLogin).not.toHaveBeenCalled();
  });

  it('renovação falha limpa a sessão, leva ao login e não repete', async () => {
    TestBed.inject(SessaoStore).definir({
      id: 'u1',
      nome: 'Ana',
      email: 'ana@escritorio.com',
      papel: 'ANALISTA',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: ['ADMISSAO'],
    });
    renovar.mockResolvedValue(false);

    const chamada = firstValueFrom(http.get('/admissoes')).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/admissoes')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
    expect(irParaLogin).toHaveBeenCalledWith(['/login'], {
      queryParams: { sessao: 'vencida' },
    });
    httpMock.expectNone('/admissoes');
  });

  it('renovação falha sem sessão anterior leva ao login sem o aviso de sessão vencida', async () => {
    renovar.mockResolvedValue(false);

    const chamada = firstValueFrom(http.get('/auth/eu')).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/auth/eu')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(irParaLogin).toHaveBeenCalledWith(['/login'], {});
  });

  it('401 em rota pública não renova, não repete e não navega', async () => {
    const chamada = firstValueFrom(http.get('/publico/admissao')).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/publico/admissao')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(renovar).not.toHaveBeenCalled();
    expect(irParaLogin).not.toHaveBeenCalled();
  });

  it('401 no login não renova nem navega', async () => {
    const chamada = firstValueFrom(http.post('/auth/login', {})).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/auth/login')
      .flush(
        { message: 'Credenciais inválidas' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(renovar).not.toHaveBeenCalled();
    expect(irParaLogin).not.toHaveBeenCalled();
  });
  it('401 vindo de /auth/renovar não dispara outra renovação e falha de vez', async () => {
    const chamada = firstValueFrom(http.post('/auth/renovar', {})).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/auth/renovar')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(renovar).not.toHaveBeenCalled();
    expect(irParaLogin).not.toHaveBeenCalled();
  });

  it('renovação ok e 401 de novo na repetição: uma renovação, uma repetição, erro sem laço', async () => {
    renovar.mockResolvedValue(true);

    const chamada = firstValueFrom(http.get('/admissoes')).catch(
      (erro: unknown) => erro,
    );
    httpMock
      .expectOne('/admissoes')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();
    httpMock
      .expectOne('/admissoes')
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await drenar();

    await expect(chamada).resolves.toMatchObject({ status: 401 });
    expect(renovar).toHaveBeenCalledTimes(1);
    httpMock.expectNone('/admissoes');
  });
});
