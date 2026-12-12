import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Problema } from './problema';

describe('Problema', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Problema);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('O problema');
    expect(raiz.id).toBe('problema');
    expect(raiz.querySelectorAll('p').length).toBe(2);
  });
});
