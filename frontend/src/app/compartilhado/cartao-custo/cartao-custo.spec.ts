import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CartaoCusto } from './cartao-custo';

describe('CartaoCusto', () => {
  const montar = (parcial: boolean) => {
    const fixture = TestBed.createComponent(CartaoCusto);
    fixture.componentRef.setInput('competencia', 'Novembro/2026');
    fixture.componentRef.setInput('empresasNaCompetencia', parcial ? 3 : 5);
    fixture.componentRef.setInput('empresasTotal', 5);
    fixture.componentRef.setInput('valor', 'R$ 4.812,37');
    fixture.componentRef.setInput('parcial', parcial);
    fixture.componentRef.setInput(
      'avisoParcial',
      'Parcial: só 3 de 5 empresas fecharam este mês.',
    );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('estado parcial mostra N de M, o valor e a faixa amarela', () => {
    const elemento = montar(true);
    expect(elemento.textContent).toContain('3 de 5 empresas');
    expect(elemento.textContent).toContain('Competência Novembro/2026');
    expect(elemento.textContent).toContain('R$ 4.812,37');
    expect(elemento.querySelector('.faixa-parcial')?.textContent).toContain(
      'Parcial: só 3 de 5 empresas fecharam este mês.',
    );
  });

  it('estado completo mostra 5 de 5 e não mostra a faixa', () => {
    const elemento = montar(false);
    expect(elemento.textContent).toContain('5 de 5 empresas');
    expect(elemento.querySelector('.faixa-parcial')).toBeNull();
  });
});
