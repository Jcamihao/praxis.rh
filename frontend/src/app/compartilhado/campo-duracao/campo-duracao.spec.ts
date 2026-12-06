import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CampoDuracao, type ValorDuracao } from './campo-duracao';

function montar(entradas: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(CampoDuracao);
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  const saidas: ValorDuracao[] = [];
  fixture.componentInstance.mudou.subscribe((v) => saidas.push(v));
  fixture.detectChanges();
  return { fixture, saidas, el: fixture.nativeElement as HTMLElement };
}

describe('CampoDuracao', () => {
  it('troca o tipo e só aceita dois dígitos nas caixas', () => {
    const { el, saidas } = montar({ horas: '2' });
    const compensar = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Compensar',
    );
    compensar?.click();
    expect(saidas[0]).toEqual({ sinal: '-', horas: '2', minutos: '' });
    const minutos = el.querySelector<HTMLInputElement>(
      'input[aria-label="Minutos"]',
    );
    if (!minutos) throw new Error('sem campo de minutos');
    minutos.value = '4a5x';
    minutos.dispatchEvent(new Event('input'));
    expect(saidas[1].minutos).toBe('45');
    expect(minutos.value).toBe('45');
  });

  it('esconde o tipo com comTipo falso e mostra o erro como alerta', () => {
    const { el } = montar({
      comTipo: false,
      erro: 'Informe horas ou minutos.',
    });
    expect(el.querySelector('prax-chips-escolha')).toBeNull();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Informe horas ou minutos.',
    );
  });
});
