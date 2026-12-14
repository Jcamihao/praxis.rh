import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GRAUS_RISCO } from '../../dominio/pgr';
import { PilulaGrau } from './pilula-grau';

describe('PilulaGrau', () => {
  it('escreve o grau e usa um estilo próprio para cada um', () => {
    const estilos = new Set<string>();
    for (const [indice, grau] of GRAUS_RISCO.entries()) {
      const fixture = TestBed.createComponent(PilulaGrau);
      fixture.componentRef.setInput('grau', grau);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('Grau ' + (indice + 1));
      estilos.add(el.querySelector('prax-pilula-dp')?.className ?? '');
    }
    expect(estilos.size).toBe(4);
  });
});
