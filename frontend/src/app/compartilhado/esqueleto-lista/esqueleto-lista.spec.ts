import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EsqueletoLista } from './esqueleto-lista';

describe('EsqueletoLista', () => {
  it('anuncia o carregamento e desenha cinco linhas', () => {
    const fixture = TestBed.createComponent(EsqueletoLista);
    fixture.componentRef.setInput('rotulo', 'Carregando a lista');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(
      el.querySelector('[aria-label="Carregando a lista"]'),
    ).not.toBeNull();
    expect(el.querySelectorAll('.linha-esqueleto').length).toBe(5);
  });
});
