import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SeloVeioAdmissao } from './selo-veio-admissao';

describe('SeloVeioAdmissao', () => {
  it('mostra a etiqueta com o ícone e o texto do design', () => {
    const fixture = TestBed.createComponent(SeloVeioAdmissao);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.textContent).toContain('Veio da admissão');
    expect(elemento.querySelector('prax-icone')).not.toBeNull();
  });
});
