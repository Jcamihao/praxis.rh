import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EmBreve } from './em-breve';

describe('EmBreve', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(EmBreve);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('Quero ser avisado');
    expect(raiz.querySelector('form#form-aviso')).not.toBeNull();
    expect(raiz.querySelectorAll('.chips li').length).toBe(2);
    expect(raiz.querySelectorAll('[hidden]').length).toBe(2);
  });
});
