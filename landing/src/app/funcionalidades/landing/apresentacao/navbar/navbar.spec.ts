import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { Navbar } from './navbar';

const LINKS = {
  testeGratis: 'https://forms.gle/abc123',
  aviso: 'https://forms.gle/def456',
};

describe('Navbar', () => {
  let raiz: HTMLElement;
  let botao: HTMLButtonElement;
  let menu: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
    });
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

  it('renderiza links, login e teste grátis', () => {
    expect(raiz.querySelectorAll('.nav-links a').length).toBe(5);
    const login = raiz.querySelector('.nav-login');
    expect(login?.textContent).toBe('Entrar');
    expect(login?.getAttribute('href')).toBe('/login');
    expect(raiz.querySelector('.menu-login')?.getAttribute('href')).toBe(
      '/login',
    );
    expect(raiz.querySelector('a[data-demo]')?.textContent).toBe(
      'Testar grátis por 14 dias',
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('href')).toBe(
      LINKS.testeGratis,
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('target')).toBe(
      '_blank',
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('rel')).toBe(
      'noopener noreferrer',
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

  it('seção ativa é null e pílula oculta no topo', () => {
    const pilula = raiz.querySelector('.nav-pilula') as HTMLElement;
    expect(
      raiz.querySelectorAll('.nav-links a[aria-current="true"]').length,
    ).toBe(0);
    expect(pilula.classList.contains('is-visivel')).toBe(false);
  });

  it('pílula recebe posição e classes ao trocar de seção e some ao voltar ao topo', () => {
    const fixture = TestBed.createComponent(Navbar);
    const navbar = fixture.componentInstance as unknown as {
      ativarSecao(id: string | null): void;
    };
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const pilula = el.querySelector('.nav-pilula') as HTMLElement;
    navbar.ativarSecao('modulos');
    fixture.detectChanges();
    expect(pilula.classList.contains('is-visivel')).toBe(true);
    expect(pilula.classList.contains('is-deslizando')).toBe(false);
    expect(pilula.style.getPropertyValue('--pilula-w')).toBe('0px');
    navbar.ativarSecao('perguntas');
    fixture.detectChanges();
    expect(pilula.classList.contains('is-deslizando')).toBe(true);
    expect(
      el.querySelector('.nav-links a[aria-current="true"]')?.textContent,
    ).toBe('Perguntas');
    navbar.ativarSecao(null);
    fixture.detectChanges();
    expect(pilula.classList.contains('is-visivel')).toBe(false);
    expect(
      el.querySelectorAll('.nav-links a[aria-current="true"]').length,
    ).toBe(0);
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
