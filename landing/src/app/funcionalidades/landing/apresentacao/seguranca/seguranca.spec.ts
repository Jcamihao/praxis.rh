import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Seguranca } from './seguranca';

describe('Seguranca', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Seguranca);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('Segurança e privacidade');
    expect(raiz.querySelectorAll('.security li').length).toBe(4);
    expect(raiz.querySelectorAll('.security svg').length).toBe(4);
  });
});
