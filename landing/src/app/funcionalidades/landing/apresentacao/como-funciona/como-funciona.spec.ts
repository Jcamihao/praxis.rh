import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ComoFunciona } from './como-funciona';

describe('ComoFunciona', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(ComoFunciona);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('Monte a sua base');
    expect(raiz.querySelectorAll('li.step').length).toBe(6);
    expect(raiz.querySelector('.step-n')?.textContent).toBe('1');
  });
});
