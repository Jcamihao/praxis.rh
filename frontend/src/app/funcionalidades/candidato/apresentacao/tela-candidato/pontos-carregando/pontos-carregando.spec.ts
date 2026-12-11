import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PontosCarregando } from './pontos-carregando';

describe('PontosCarregando', () => {
  it('desenha três pontos escondidos dos leitores de tela', () => {
    const fixture = TestBed.createComponent(PontosCarregando);
    fixture.detectChanges();
    const pontos = fixture.nativeElement as HTMLElement;

    expect(pontos.querySelectorAll('i')).toHaveLength(3);
    expect(pontos.querySelector('.pontos')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });
});
