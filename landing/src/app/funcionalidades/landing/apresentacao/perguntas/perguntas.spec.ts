import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Perguntas } from './perguntas';

describe('Perguntas', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Perguntas);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('Preciso instalar algo?');
    expect(raiz.querySelectorAll('details').length).toBe(3);
    expect(raiz.querySelectorAll('details[open]').length).toBe(0);
  });
});
