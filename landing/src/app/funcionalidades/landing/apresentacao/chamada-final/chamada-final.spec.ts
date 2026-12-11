import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChamadaFinal } from './chamada-final';

describe('ChamadaFinal', () => {
  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(ChamadaFinal);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain(
      'Veja o sistema funcionando com os dados da sua rotina',
    );
    expect(raiz.querySelector('a[data-demo]')?.textContent).toBe(
      'Agendar demonstração',
    );
  });
});
