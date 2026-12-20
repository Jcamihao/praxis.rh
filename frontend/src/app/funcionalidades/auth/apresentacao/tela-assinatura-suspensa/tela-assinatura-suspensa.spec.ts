import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { RepositorioSessao } from '../../aplicacao/repositorio-sessao';
import { TelaAssinaturaSuspensa } from './tela-assinatura-suspensa';

describe('TelaAssinaturaSuspensa', () => {
  const sair = vi.fn<() => Promise<void>>();
  const sairDeTodos = vi.fn<() => Promise<void>>();
  let irPara: MockInstance<Router['navigate']>;

  const comEstado = (estado: unknown) => {
    history.replaceState(estado, '');
    const fixture = TestBed.createComponent(TelaAssinaturaSuspensa);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    sair.mockReset().mockResolvedValue(undefined);
    sairDeTodos.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair, sairDeTodos } },
      ],
    });
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  it('conta atrasada mostra o texto de suspensão, Pagar com rel seguro e Sair', () => {
    const tela = comEstado({
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: 'https://pagamento.exemplo/fatura/1',
    });

    expect(tela.querySelector('h1')?.textContent?.trim()).toBe(
      'Acesso suspenso.',
    );
    expect(tela.textContent).toContain(
      'O acesso está suspenso por falta de pagamento.',
    );
    const pagar = tela.querySelector('a.acao') as HTMLAnchorElement;
    expect(pagar.textContent?.trim()).toBe('Pagar');
    expect(pagar.getAttribute('href')).toBe(
      'https://pagamento.exemplo/fatura/1',
    );
    expect(pagar.getAttribute('target')).toBe('_blank');
    expect(pagar.getAttribute('rel')).toBe('noopener noreferrer');
    expect(tela.querySelector('button.acao')?.textContent?.trim()).toBe('Sair');
  });

  it('conta cancelada mostra o texto de cancelamento', () => {
    const tela = comEstado({ codigo: 'ASSINATURA_CANCELADA' });

    expect(tela.querySelector('h1')?.textContent?.trim()).toBe(
      'Assinatura cancelada.',
    );
    expect(tela.textContent).toContain('A assinatura foi cancelada.');
  });

  it('sem link no estado (recarregou) mostra só o contato e Sair', () => {
    const tela = comEstado(null);

    expect(tela.querySelector('a.acao')).toBeNull();
    expect(tela.textContent).toContain('tech.praxis.hq@gmail.com');
    expect(tela.querySelector('button.acao')?.textContent?.trim()).toBe('Sair');
  });

  it('link que não é https não aparece', () => {
    const tela = comEstado({
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: 'http://inseguro.exemplo',
    });

    expect(tela.querySelector('a.acao')).toBeNull();
  });

  it('Sair chama o servidor e vai ao login', async () => {
    const tela = comEstado({ codigo: 'ASSINATURA_ATRASADA' });

    (tela.querySelector('button.acao') as HTMLButtonElement).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sair).toHaveBeenCalledTimes(1);
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });
});
