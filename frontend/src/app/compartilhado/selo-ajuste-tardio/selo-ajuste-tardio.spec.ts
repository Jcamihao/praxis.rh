import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SeloAjusteTardio } from './selo-ajuste-tardio';

describe('SeloAjusteTardio', () => {
  it('mostra a pílula amarela com o ícone de histórico e o rótulo', () => {
    const fixture = TestBed.createComponent(SeloAjusteTardio);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.textContent).toContain('Ajuste tardio');
    expect(
      elemento
        .querySelector('prax-pilula-dp')
        ?.classList.contains('tom-amarelo'),
    ).toBe(true);
    expect(elemento.querySelector('svg')).not.toBeNull();
  });
});
