import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Navbar } from './navbar';

describe('Navbar', () => {
  let raiz: HTMLElement;
  let botao: HTMLButtonElement;
  let menu: HTMLElement;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const fixture = TestBed.createComponent(Navbar);
    fixture.detectChanges();
    await fixture.whenStable();
    raiz = fixture.nativeElement as HTMLElement;
    botao = raiz.querySelector('.nav-toggle') as HTMLButtonElement;
    menu = raiz.querySelector('#menu-celular') as HTMLElement;
    document.body.appendChild(raiz);
  });

  const atualizar = async () => {
    TestBed.tick();
    await Promise.resolve();
  };

  it('renderiza links, login e demonstração', () => {
    expect(raiz.querySelectorAll('.nav-links a').length).toBe(5);
    const login = raiz.querySelector('.nav-login');
    expect(login?.textContent).toBe('Entrar');
    expect(login?.getAttribute('href')).toBe('/login');
    expect(raiz.querySelector('.menu-login')?.getAttribute('href')).toBe(
      '/login',
    );
    expect(raiz.querySelector('a[data-demo]')?.textContent).toBe(
      'Agendar demonstração',
    );
  });

  it('começa com o menu fechado e atributos aria corretos', () => {
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(botao.getAttribute('aria-label')).toBe('Abrir menu');
    expect(botao.getAttribute('aria-controls')).toBe('menu-celular');
    expect(menu.hasAttribute('hidden')).toBe(true);
  });

  it('abre e fecha o menu com clique', async () => {
    botao.click();
    await atualizar();
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.getAttribute('aria-label')).toBe('Fechar menu');
    expect(menu.hasAttribute('hidden')).toBe(false);
    botao.click();
    await atualizar();
    expect(menu.hasAttribute('hidden')).toBe(true);
  });

  it('fecha o menu ao clicar em um link', async () => {
    botao.click();
    await atualizar();
    (menu.querySelector('a') as HTMLAnchorElement).click();
    await atualizar();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
  });

  it('fecha o menu com Esc e devolve o foco ao botão', async () => {
    botao.click();
    await atualizar();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(botao);
  });

  it('marca a seção ativa ao rolar', () => {
    const instancia = TestBed.createComponent(Navbar);
    const navbar = instancia.componentInstance as unknown as {
      secaoAtiva: { set(id: string): void };
    };
    instancia.detectChanges();
    navbar.secaoAtiva.set('modulos');
    instancia.detectChanges();
    const ativos = (instancia.nativeElement as HTMLElement).querySelectorAll(
      '.nav-links a[aria-current="true"]',
    );
    expect(ativos.length).toBe(1);
    expect(ativos[0].textContent).toBe('Módulos');
  });
});
