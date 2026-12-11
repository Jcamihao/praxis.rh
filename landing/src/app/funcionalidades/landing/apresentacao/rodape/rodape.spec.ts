import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Rodape } from './rodape';

describe('Rodape', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Rodape);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('contato@praxishq.com.br');
    expect(texto).toContain('© ' + new Date().getFullYear() + ' Praxis');
    expect(raiz.querySelectorAll('li').length).toBe(3);
  });
});
