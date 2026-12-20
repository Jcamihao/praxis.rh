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
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { interceptorAssinatura } from './interceptor-assinatura';

const LINK = 'https://pagamento.exemplo/fatura/1';

describe('interceptorAssinatura', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorAssinatura])),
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

  it('ASSINATURA_ATRASADA leva à suspensa com código e link no estado, e mantém a sessão', async () => {
    await falhar('/admissoes', 402, {
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: LINK,
    });
    expect(irPara).toHaveBeenCalledWith(['/assinatura-suspensa'], {
      state: { codigo: 'ASSINATURA_ATRASADA', urlPagamento: LINK },
    });
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(true);
  });

  it('ASSINATURA_CANCELADA leva à suspensa sem link quando o corpo não traz https', async () => {
    await falhar('/pessoas', 402, {
      codigo: 'ASSINATURA_CANCELADA',
      urlPagamento: 'http://inseguro.exemplo',
    });
    expect(irPara).toHaveBeenCalledWith(['/assinatura-suspensa'], {
      state: { codigo: 'ASSINATURA_CANCELADA', urlPagamento: null },
    });
  });

  it('ASSINATURA_SOMENTE_LEITURA não redireciona e devolve o erro a quem chamou', async () => {
    const erro = await falhar('/pessoas', 402, {
      codigo: 'ASSINATURA_SOMENTE_LEITURA',
    });
    expect(erro).toMatchObject({ status: 402 });
    expect(irPara).not.toHaveBeenCalled();
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(true);
  });

  it('402 de outro código não redireciona', async () => {
    await falhar('/admissoes', 402, { codigo: 'OUTRO' });
    expect(irPara).not.toHaveBeenCalled();
  });

  it('ASSINATURA_ATRASADA no login não redireciona', async () => {
    await falhar('/auth/login', 402, { codigo: 'ASSINATURA_ATRASADA' });
    expect(irPara).not.toHaveBeenCalled();
  });

  it('ASSINATURA_ATRASADA em rota pública não redireciona', async () => {
    await falhar('/publico/convite/aceitar', 402, {
      codigo: 'ASSINATURA_ATRASADA',
    });
    expect(irPara).not.toHaveBeenCalled();
  });

  it('erro sem 402 segue intacto', async () => {
    const erro = await falhar('/admissoes', 500, {
      codigo: 'ASSINATURA_ATRASADA',
    });
    expect(erro).toMatchObject({ status: 500 });
    expect(irPara).not.toHaveBeenCalled();
  });
});
