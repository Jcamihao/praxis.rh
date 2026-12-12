import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CalendarioAusencias } from './calendario-ausencias';

describe('CalendarioAusencias', () => {
  it('desenha a barra com rótulo acessível e o subtítulo da pessoa', () => {
    const fixture = TestBed.createComponent(CalendarioAusencias);
    fixture.componentRef.setInput('marcas', [
      { esquerdaPct: 0, rotulo: '1 dez' },
    ]);
    fixture.componentRef.setInput('hojePct', null);
    fixture.componentRef.setInput('linhas', [
      {
        vinculoId: 'v1',
        nome: 'Ana',
        barras: [
          {
            id: 'b1',
            tipo: 'FERIAS',
            inicio: '2026-12-05',
            fim: '2026-12-11',
            situacao: 'PEDIDA',
            esquerdaPct: 10,
            larguraPct: 20,
            rotuloDentro: true,
          },
        ],
      },
    ]);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.textContent).toMatch(/Férias\s+· pendente/);
    expect(elemento.querySelector('.barra')?.getAttribute('aria-label')).toBe(
      'Férias, 05/12 – 11/12, pedida',
    );
  });
});
