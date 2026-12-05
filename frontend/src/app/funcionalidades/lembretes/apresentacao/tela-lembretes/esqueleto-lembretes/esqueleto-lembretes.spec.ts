import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EsqueletoLembretes } from './esqueleto-lembretes';

describe('EsqueletoLembretes', () => {
  it('anuncia o carregamento e desenha cinco linhas', () => {
    const fixture = TestBed.createComponent(EsqueletoLembretes);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(el.querySelectorAll('.linha-esqueleto').length).toBe(5);
  });
});
