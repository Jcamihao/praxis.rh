import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { Topo } from './topo';

const LINKS = {
  demonstracao: 'https://forms.gle/abc123',
  aviso: 'https://forms.gle/def456',
};

describe('Topo', () => {
  it('renderiza os textos principais', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
    });
    const fixture = TestBed.createComponent(Topo);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain(
      'RH organizado, do primeiro dia ao ponto de cada mês',
    );
    expect(raiz.querySelector('h1 .dot')?.textContent).toBe('.');
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('href')).toBe(
      LINKS.demonstracao,
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('target')).toBe(
      '_blank',
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('rel')).toBe(
      'noopener noreferrer',
    );
    expect(raiz.querySelectorAll('img').length).toBe(2);
  });
});
