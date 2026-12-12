import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { PaginaContratar } from './pagina-contratar';

const LINKS = {
  demonstracao: 'https://forms.gle/abc123',
  aviso: 'https://forms.gle/def456',
};

function montar(): HTMLElement {
  TestBed.configureTestingModule({
    providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
  });
  const fixture = TestBed.createComponent(PaginaContratar);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PaginaContratar', () => {
  it('monta cabeçalho, resumo do Essencial, 3 passos e rodapé', () => {
    const raiz = montar();
    expect(raiz.querySelector('h1')?.textContent).toBe('Contratar.');
    expect(raiz.querySelector('header#topo-nav .nav-login')).not.toBeNull();
    expect(raiz.querySelector('.form-card h2')?.textContent).toBe('Essencial');
    expect(raiz.querySelector('.form-resumo')?.textContent).toContain(
      'Pessoas, Admissão, Férias e Ponto',
    );
    expect(raiz.querySelectorAll('.passos li')).toHaveLength(3);
    expect(raiz.querySelector('form')).toBeNull();
    expect(raiz.querySelector('footer a.logo')?.getAttribute('href')).toBe(
      '../',
    );
  });

  it('botão abre o Google Forms de demonstração em nova aba', () => {
    const botao = montar().querySelector<HTMLAnchorElement>('.form-actions a')!;
    expect(botao.textContent).toBe('Abrir formulário');
    expect(botao.getAttribute('href')).toBe(LINKS.demonstracao);
    expect(botao.getAttribute('target')).toBe('_blank');
    expect(botao.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('define título, descrição e noindex', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
    });
    TestBed.createComponent(PaginaContratar);
    expect(TestBed.inject(Title).getTitle()).toBe('Contratar · Praxis RH');
    const meta = TestBed.inject(Meta);
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(meta.getTag('name="description"')?.content).toBe(
      'Preencha o formulário para pedir uma demonstração do Praxis RH.',
    );
  });
});
