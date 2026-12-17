import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChipsDia } from './chips-dia';

describe('ChipsDia', () => {
  const montar = (dias: readonly string[]) => {
    const fixture = TestBed.createComponent(ChipsDia);
    fixture.componentRef.setInput('dias', dias);
    fixture.componentRef.setInput('rotulo', 'Dias com hora extra');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('formata cada dia ISO como dd/mm e usa o rótulo na lista', () => {
    const elemento = montar(['2026-11-03', '2026-11-05']);
    const itens = Array.from(elemento.querySelectorAll('li')).map((li) =>
      li.textContent?.trim(),
    );
    expect(itens).toEqual(['03/11', '05/11']);
    expect(elemento.querySelector('ul')?.getAttribute('aria-label')).toBe(
      'Dias com hora extra',
    );
  });

  it('aceita até 31 dias, todos só leitura (sem botão)', () => {
    const dias = Array.from(
      { length: 31 },
      (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`,
    );
    const elemento = montar(dias);
    expect(elemento.querySelectorAll('li').length).toBe(31);
    expect(elemento.querySelector('button')).toBeNull();
    expect(elemento.querySelectorAll('li')[30].textContent?.trim()).toBe(
      '31/12',
    );
  });

  it('lista vazia não mostra nenhum chip', () => {
    expect(montar([]).querySelectorAll('li').length).toBe(0);
  });
});
