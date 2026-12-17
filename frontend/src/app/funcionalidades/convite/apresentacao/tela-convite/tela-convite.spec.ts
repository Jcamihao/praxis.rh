import { provideHttpClient } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenDoLink } from '../../../candidato/aplicacao/token-do-link';
import { RepositorioConvite } from '../../aplicacao/repositorio-convite';
import { TelaConvite } from './tela-convite';

const SEGREDO = 'TOKEN-SECRETO-DE-TESTE-0123456789';
const SENHA = 'senha-forte-1';

describe('TelaConvite', () => {
  const aceitar = vi.fn<(token: string, senha: string) => Promise<void>>();

  const montar = (): ComponentFixture<TelaConvite> => {
    const fixture = TestBed.createComponent(TelaConvite);
    fixture.detectChanges();
    return fixture;
  };

  const raiz = (fixture: ComponentFixture<TelaConvite>) =>
    fixture.nativeElement as HTMLElement;

  const preencher = (
    fixture: ComponentFixture<TelaConvite>,
    senha: string,
    confirmacao: string,
  ) => {
    const campos = raiz(fixture).querySelectorAll<HTMLInputElement>('input');
    campos[0].value = senha;
    campos[0].dispatchEvent(new Event('input'));
    campos[1].value = confirmacao;
    campos[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const enviar = (fixture: ComponentFixture<TelaConvite>) => {
    raiz(fixture)
      .querySelector<HTMLFormElement>('form')
      ?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    aceitar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: RepositorioConvite, useValue: { aceitar } },
      ],
    });
    TestBed.inject(TokenDoLink).definir(SEGREDO);
  });

  it('senha curta não envia e mostra o mínimo', async () => {
    const fixture = montar();
    preencher(fixture, 'curta', 'curta');
    enviar(fixture);
    await fixture.whenStable();
    expect(aceitar).not.toHaveBeenCalled();
    expect(raiz(fixture).textContent).toContain(
      'Use pelo menos 10 caracteres.',
    );
  });

  it('confirmação diferente não envia', async () => {
    const fixture = montar();
    preencher(fixture, SENHA, 'outra-senha-2');
    enviar(fixture);
    await fixture.whenStable();
    expect(aceitar).not.toHaveBeenCalled();
    expect(raiz(fixture).textContent).toContain('As senhas não são iguais.');
  });

  it('sucesso mostra Senha definida e tira o token da memória', async () => {
    aceitar.mockResolvedValue(undefined);
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aceitar).toHaveBeenCalledWith(SEGREDO, SENHA);
    expect(raiz(fixture).textContent).toContain('Senha definida');
    expect(TestBed.inject(TokenDoLink).obter()).toBeNull();
  });

  it('convite expirado mostra a mensagem genérica, sem o token', async () => {
    aceitar.mockRejectedValue({ status: 410, mensagem: 'expirado' });
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    await fixture.whenStable();
    fixture.detectChanges();
    const texto = raiz(fixture).textContent ?? '';
    expect(texto).toContain(
      'Convite inválido ou expirado. Peça um novo ao administrador.',
    );
    expect(texto).not.toContain(SEGREDO);
  });

  it('sem token nunca chama o servidor', async () => {
    TestBed.inject(TokenDoLink).limpar();
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    await fixture.whenStable();
    expect(aceitar).not.toHaveBeenCalled();
  });
  it('erro 422 mostra a mensagem do servidor', async () => {
    aceitar.mockRejectedValue({ status: 422, mensagem: 'Senha comum demais.' });
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(raiz(fixture).textContent).toContain('Senha comum demais.');
  });

  it('envio duplo enquanto aguarda chama o servidor uma vez', async () => {
    let liberar!: () => void;
    aceitar.mockImplementation(
      () => new Promise<void>((resolve) => (liberar = resolve)),
    );
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    enviar(fixture);
    expect(aceitar).toHaveBeenCalledTimes(1);
    liberar();
    await fixture.whenStable();
  });

  it('limpa os campos de senha após o sucesso', async () => {
    aceitar.mockResolvedValue(undefined);
    const fixture = montar();
    preencher(fixture, SENHA, SENHA);
    enviar(fixture);
    await fixture.whenStable();
    const { form } = fixture.componentInstance as unknown as {
      form: { getRawValue(): { senha: string; confirmacao: string } };
    };
    expect(form.getRawValue()).toEqual({ senha: '', confirmacao: '' });
  });
});
