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
import { SessaoStore } from '../../aplicacao/sessao.store';
import { TelaTesteEncerrado } from './tela-teste-encerrado';

describe('TelaTesteEncerrado', () => {
  const sair = vi.fn<() => Promise<void>>();
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    sair.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: RepositorioSessao,
          useValue: { sair, sairDeTodos: vi.fn() },
        },
      ],
    });
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  const montar = () => {
    const fixture = TestBed.createComponent(TelaTesteEncerrado);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o aviso, a guarda de 30 dias e o contato, sem botão de pagar', () => {
    const tela = montar();
    expect(tela.textContent).toContain('Seu teste grátis terminou.');
    expect(tela.textContent).toContain(
      'Seus dados ficam guardados por 30 dias.',
    );
    expect(tela.textContent).toContain('tech.praxis.hq@gmail.com');
    expect(tela.querySelectorAll('button')).toHaveLength(1);
    expect(tela.textContent).not.toMatch(/pagar|plano|R\$/i);
  });

  it('Sair encerra a sessão e vai para o login', async () => {
    sair.mockResolvedValue(undefined);
    const tela = montar();
    tela.querySelector('button')!.click();
    await vi.waitFor(() => expect(irPara).toHaveBeenCalledWith(['/login']));
    expect(sair).toHaveBeenCalledTimes(1);
  });

  it('falha no Sair (ex.: 402 no /auth/sair) ainda leva ao login', async () => {
    sair.mockRejectedValue({ status: 402 });
    TestBed.inject(SessaoStore).definir({
      id: 'u1',
      nome: 'Ana',
      email: 'a@b.com',
      papel: 'ADMIN',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: [],
    });
    const tela = montar();
    tela.querySelector('button')!.click();
    await vi.waitFor(() => expect(irPara).toHaveBeenCalledWith(['/login']));
  });
});
