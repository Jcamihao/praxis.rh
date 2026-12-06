import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import type { Perfil } from '../../funcionalidades/auth/dominio/perfil';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { Moldura } from './moldura';

describe('Moldura', () => {
  const base: Perfil = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'e1', nome: 'Escritório' },
    modulos: ['PESSOAS', 'ADMISSAO'],
  };
  const sair = vi.fn<() => Promise<void>>();
  const sairDeTodos = vi.fn<() => Promise<void>>();
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    sair.mockReset();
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

  const montar = (perfil: Perfil) => {
    TestBed.inject(SessaoStore).definir(perfil);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture;
  };

  it('mostra Admissões e Empresas com o módulo ativo', () => {
    const painel = montar(base).nativeElement as HTMLElement;
    const links = [...painel.querySelectorAll('.barra a')].map((a) =>
      a.textContent?.trim(),
    );

    expect(links).toEqual([
      'Início',
      'Pessoas',
      'Admissões',
      'Empresas',
      'Lembretes',
    ]);
    expect(painel.querySelector('.nome')?.textContent?.trim()).toBe('Ana');
    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Analista',
    );
  });

  it('sem módulo, esconde as áreas e mantém só Lembretes (não depende de módulo)', () => {
    const painel = montar({ ...base, modulos: [] })
      .nativeElement as HTMLElement;
    const links = [...painel.querySelectorAll('.barra a')].map((a) =>
      a.textContent?.trim(),
    );

    expect(links).toEqual(['Lembretes']);
  });

  it('agrupa a navegação do desktop em menus e abre/fecha o grupo', () => {
    const fixture = montar({
      ...base,
      modulos: ['PESSOAS', 'ADMISSAO', 'PONTO'],
    });
    const painel = fixture.nativeElement as HTMLElement;
    const botoes = [...painel.querySelectorAll('.pill .grupo > button')];
    expect(botoes.map((b) => b.textContent?.trim())).toEqual([
      'Cadastros',
      'Tempo',
    ]);

    const cadastros = botoes[0] as HTMLButtonElement;
    cadastros.click();
    fixture.detectChanges();
    expect(cadastros.getAttribute('aria-expanded')).toBe('true');
    expect(painel.querySelector('#grupo-cadastros')?.textContent).toContain(
      'Empresas',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(cadastros.getAttribute('aria-expanded')).toBe('false');
  });

  it('mostra o papel de administrador', () => {
    const painel = montar({ ...base, papel: 'ADMIN' })
      .nativeElement as HTMLElement;

    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Administrador',
    );
  });

  it('sair chama o servidor, limpa a sessão e vai ao login', async () => {
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      painel.querySelector('#menu-conta .separada') as HTMLButtonElement
    ).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sair).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });

  it('abre o menu da conta com nome, e-mail e as saídas', () => {
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;
    const botao = painel.querySelector('.perfil') as HTMLButtonElement;

    botao.click();
    fixture.detectChanges();
    const menu = painel.querySelector('#menu-conta') as HTMLElement;
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(menu.textContent).toContain('ana@escritorio.com');
    expect(menu.textContent).toContain('Sair de todos os dispositivos');
    expect(menu.textContent).not.toContain('Empresas e modelos');
  });

  it('Empresas e modelos aparece só para administrador', () => {
    const fixture = montar({ ...base, papel: 'ADMIN' });
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(painel.querySelector('#menu-conta')?.textContent).toContain(
      'Empresas e modelos',
    );
  });

  it('Sair de todos os dispositivos chama o servidor e vai ao login', async () => {
    sairDeTodos.mockResolvedValue(undefined);
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    const itens = [...painel.querySelectorAll('#menu-conta [role="menuitem"]')];
    (
      itens.find((i) =>
        i.textContent?.includes('todos os dispositivos'),
      ) as HTMLButtonElement
    ).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sairDeTodos).toHaveBeenCalledTimes(1);
    expect(sair).not.toHaveBeenCalled();
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });

  const montarComAviso = (aviso: string | null) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair, sairDeTodos } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap(aviso ? { aviso } : {})),
            snapshot: {
              queryParamMap: convertToParamMap(aviso ? { aviso } : {}),
            },
          },
        },
      ],
    });
    TestBed.inject(SessaoStore).definir(base);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o aviso de acesso quando a guarda devolve com aviso=acesso', () => {
    const painel = montarComAviso('acesso');

    expect(painel.querySelector('.aviso-acesso')?.textContent).toContain(
      'Este módulo não está liberado para você. Fale com o administrador.',
    );
  });

  it('sem o parâmetro, não mostra aviso', () => {
    const painel = montarComAviso(null);

    expect(painel.querySelector('.aviso-acesso')).toBeNull();
  });
});
