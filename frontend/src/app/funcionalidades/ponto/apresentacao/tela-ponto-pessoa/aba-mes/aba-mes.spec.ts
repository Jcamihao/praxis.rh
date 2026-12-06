import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { LinhaMes } from '../../../dominio/mes-ponto';
import { AbaMes } from './aba-mes';

const linhas: LinhaMes[] = [
  {
    dia: '2026-11-04',
    numero: '04',
    semana: 'qua',
    batidas: ['08:58', '12:04', '13:05', '18:09'],
    horas: '8h 10min',
    tipo: 'ok',
    rotulo: '',
  },
  {
    dia: '2026-11-11',
    numero: '11',
    semana: 'qua',
    batidas: null,
    horas: '—',
    tipo: 'pendente',
    rotulo: 'Sem registro',
  },
];

describe('AbaMes', () => {
  it('mostra título, totais, cabeçalho e uma linha por dia; Ajustar emite o dia', () => {
    const fixture = TestBed.createComponent(AbaMes);
    fixture.componentRef.setInput('mes', '2026-11');
    fixture.componentRef.setInput('linhas', linhas);
    fixture.componentRef.setInput('total', '168h');
    fixture.componentRef.setInput('saldo', '+2h 10min');
    const dias: string[] = [];
    const meses: number[] = [];
    fixture.componentInstance.ajustar.subscribe((d) => dias.push(d));
    fixture.componentInstance.mudarMes.subscribe((d) => meses.push(d));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Novembro');
    expect(el.textContent).toContain('Total do mês');
    expect(el.textContent).toContain('168h');
    expect(el.textContent).toContain('+2h 10min');
    expect(el.textContent).toContain('Saída p/ intervalo');
    expect(el.querySelectorAll('prax-dia-ponto')).toHaveLength(2);
    el.querySelector<HTMLButtonElement>('button.ajustar')?.click();
    expect(dias).toEqual(['2026-11-11']);
    el.querySelector<HTMLButtonElement>(
      'button[aria-label="Próximo mês"]',
    )?.click();
    expect(meses).toEqual([1]);
  });
});
