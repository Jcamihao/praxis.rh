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
import type { Perfil } from '../../dominio/perfil';
import { RepositorioSessao } from '../../aplicacao/repositorio-sessao';
import { TelaLogin } from './tela-login';

describe('TelaLogin', () => {
  const perfil: Perfil = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'e1', nome: 'Escritório' },
    modulos: ['ADMISSAO'],
  };
  const entrar = vi.fn<(email: string, senha: string) => Promise<Perfil>>();
  let irPara: MockInstance<Router['navigate']>;

  const montar = () => {
    const fixture = TestBed.createComponent(TelaLogin);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;

    const preencher = (seletor: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(seletor)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    const submeter = async () => {
      elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const alerta = () =>
      (elemento.querySelector('[role="alert"]')?.textContent ?? '').trim();
    const botaoEntrar = () =>
      elemento.querySelector<HTMLButtonElement>('button[type=submit]')!;
    return { fixture, elemento, preencher, submeter, alerta, botaoEntrar };
  };

  beforeEach(() => {
    entrar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { entrar } },
      ],
    });
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  it('login válido guarda a sessão e entra no painel', async () => {
    entrar.mockResolvedValue(perfil);
    const { preencher, submeter } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(entrar).toHaveBeenCalledWith('ana@escritorio.com', 'senha-123');
    expect(irPara).toHaveBeenCalledWith(['/inicio']);
  });

  it('401 mostra a mesma mensagem para os dois campos', async () => {
    entrar.mockRejectedValue({
      status: 401,
      mensagem: 'Credenciais inválidas',
    });
    const { preencher, submeter, alerta } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'errada');
    await submeter();

    expect(alerta()).toBe('E-mail ou senha não conferem.');
    expect(irPara).not.toHaveBeenCalled();
  });

  it('429 mostra a espera do Retry-After', async () => {
    entrar.mockRejectedValue({
      status: 429,
      mensagem: 'Muitas tentativas. Tente mais tarde.',
      retryAfterSegundos: 42,
    });
    const { preencher, submeter, alerta, botaoEntrar } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(alerta()).toContain('42 segundos');
    expect(botaoEntrar().disabled).toBe(true);
  });

  it('429 acima de 60 segundos mostra a espera em minutos', async () => {
    entrar.mockRejectedValue({ status: 429, retryAfterSegundos: 720 });
    const { preencher, submeter, alerta } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(alerta()).toBe('Muitas tentativas. Tente de novo em 12 minutos.');
  });

  it('sessão vencida mostra o aviso de entrar de novo', async () => {
    await TestBed.inject(Router).navigateByUrl('/?sessao=vencida');
    const { elemento } = montar();

    expect(elemento.querySelector('[role="status"]')?.textContent).toContain(
      'Sua sessão acabou. Entre de novo.',
    );
  });

  it('sem o parâmetro não mostra o aviso de sessão', () => {
    const { elemento } = montar();

    expect(elemento.querySelector('[role="status"]')).toBeNull();
  });

  it('campos vazios não chamam o servidor', async () => {
    const { submeter, alerta } = montar();

    await submeter();

    expect(entrar).not.toHaveBeenCalled();
    expect(alerta()).toBe('Preencha e-mail e senha.');
  });

  it('falha de servidor mostra a mensagem de tentar de novo', async () => {
    entrar.mockRejectedValue({ status: 500, mensagem: 'Erro interno' });
    const { preencher, submeter, alerta } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(alerta()).toBe('Não deu para entrar agora. Tente de novo.');
  });

  it('falha de rede mostra a mensagem de tentar de novo', async () => {
    entrar.mockRejectedValue({ status: 0, mensagem: 'Failed to fetch' });
    const { preencher, submeter, alerta } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(alerta()).toBe('Não deu para entrar agora. Tente de novo.');
  });

  it('402 TESTE_ENCERRADO mostra o aviso dentro do login, sem redirecionar', async () => {
    entrar.mockRejectedValue({
      status: 402,
      mensagem: 'teste encerrado',
      codigo: 'TESTE_ENCERRADO',
    });
    const { preencher, submeter, elemento } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'senha-123');
    await submeter();

    expect(elemento.textContent).toContain('Seu teste grátis terminou.');
    expect(elemento.textContent).toContain(
      'Seus dados ficam guardados por 30 dias.',
    );
    expect(irPara).not.toHaveBeenCalled();
  });

  it('senha errada continua com a mensagem genérica, sem aviso de teste', async () => {
    entrar.mockRejectedValue({ status: 401, mensagem: 'x' });
    const { preencher, submeter, alerta, elemento } = montar();

    preencher('input[type=email]', 'ana@escritorio.com');
    preencher('input[type=password]', 'errada');
    await submeter();

    expect(alerta()).toBe('E-mail ou senha não conferem.');
    expect(elemento.textContent).not.toContain('Seu teste grátis terminou.');
  });
});
