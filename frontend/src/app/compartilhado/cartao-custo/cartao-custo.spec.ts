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

  it('mostra os indicadores extras ao lado do valor, com travessão quando não há dado', () => {
    const fixture = TestBed.createComponent(CartaoCusto);
    fixture.componentRef.setInput('competencia', 'Novembro/2026');
    fixture.componentRef.setInput('empresasNaCompetencia', 5);
    fixture.componentRef.setInput('empresasTotal', 5);
    fixture.componentRef.setInput('valor', 'R$ 4.812,37');
    fixture.componentRef.setInput('indicadores', [
      { rotulo: 'Absenteísmo', valor: '2,35%' },
      { rotulo: 'Rotatividade em 12 meses', valor: '—' },
    ]);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const celulas = elemento.querySelectorAll('.celula');
    expect(celulas).toHaveLength(3);
    expect(celulas[1].textContent).toContain('2,35%');
    expect(celulas[1].textContent).toContain('Absenteísmo');
    expect(celulas[2].textContent).toContain('—');
    expect(elemento.querySelector('.sem-dados')).toBeNull();
  });

  it('mostra a nota de sem dados quando o texto é dado', () => {
    const fixture = TestBed.createComponent(CartaoCusto);
    fixture.componentRef.setInput('competencia', 'Novembro/2026');
    fixture.componentRef.setInput('empresasNaCompetencia', 5);
    fixture.componentRef.setInput('empresasTotal', 5);
    fixture.componentRef.setInput('valor', 'R$ 0,00');
    fixture.componentRef.setInput('notaSemDados', 'Sem dados para calcular.');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.sem-dados')
        ?.textContent,
    ).toContain('Sem dados para calcular.');
  });
});
