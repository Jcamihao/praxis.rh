import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Topo } from './topo';

describe('Topo', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Topo);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain(
      'RH organizado, do primeiro dia ao ponto de cada mês',
    );
    expect(raiz.querySelector('h1 .dot')?.textContent).toBe('.');
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('href')).toContain(
      'mailto:',
    );
    expect(raiz.querySelectorAll('img').length).toBe(2);
  });
});
