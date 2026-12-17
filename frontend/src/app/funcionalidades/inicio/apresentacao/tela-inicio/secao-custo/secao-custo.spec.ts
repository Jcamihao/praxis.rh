import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { CustoInicio } from '../../../dominio/inicio';
import { SecaoCusto } from './secao-custo';

const custo: CustoInicio = {
  competencia: { ano: 2026, mes: 11 },
  empresasNaCompetencia: 5,
  empresasComFolha: 3,
  heCentavos: 481237,
  absenteismoBps: 235,
  rotatividade12mBps: null,
};

describe('SecaoCusto', () => {
  const montar = (dados: CustoInicio) => {
    const fixture = TestBed.createComponent(SecaoCusto);
    fixture.componentRef.setInput('numero', '06');
    fixture.componentRef.setInput('custo', dados);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o título, a competência, N de M e os três indicadores', () => {
    const elemento = montar(custo);
    expect(elemento.textContent).toContain('Custo');
    expect(elemento.textContent).toContain('Só administradores veem.');
    expect(elemento.textContent).toContain('Competência Novembro/2026');
    expect(elemento.textContent).toContain('3 de 5 empresas');
    expect(elemento.textContent).toContain('R$ 4.812,37');
    expect(elemento.textContent).toContain('Horas extras do mês');
    expect(elemento.textContent).toContain('2,35%');
    expect(elemento.textContent).toContain('Rotatividade em 12 meses');
  });

  it('indicador sem dado mostra travessão e a nota do design', () => {
    const elemento = montar(custo);
    expect(elemento.textContent).toContain('Indicador sem dado mostra "—".');
  });

  it('estado parcial mostra a faixa amarela com o texto do design', () => {
    const elemento = montar(custo);
    expect(elemento.querySelector('.faixa-parcial')?.textContent).toContain(
      'Parcial: só 3 de 5 empresas fecharam este mês.',
    );
  });

  it('todas as empresas fecharam: sem faixa parcial', () => {
    const elemento = montar({ ...custo, empresasComFolha: 5 });
    expect(elemento.querySelector('.faixa-parcial')).toBeNull();
    expect(elemento.textContent).toContain('5 de 5 empresas');
  });

  it('sem dado de nenhum indicador em porcentagem mostra a nota de sem dados', () => {
    const elemento = montar({
      ...custo,
      absenteismoBps: null,
      rotatividade12mBps: null,
    });
    expect(elemento.textContent).toContain('Sem dados para calcular.');
  });
});
