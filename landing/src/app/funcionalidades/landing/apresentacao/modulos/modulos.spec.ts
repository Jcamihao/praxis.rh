import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Modulos } from './modulos';

describe('Modulos', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Modulos);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('Pacote Essencial');
    expect(raiz.querySelectorAll('li.feature').length).toBe(4);
    expect(raiz.querySelectorAll('img[loading="lazy"]').length).toBe(8);
    expect(texto).toContain('04 / 04');
  });
});
