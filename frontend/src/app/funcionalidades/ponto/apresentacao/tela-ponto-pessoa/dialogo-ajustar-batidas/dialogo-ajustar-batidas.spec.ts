import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { Batidas } from '../../../dominio/ponto';
import { DialogoAjustarBatidas } from './dialogo-ajustar-batidas';

function montar() {
  const fixture = TestBed.createComponent(DialogoAjustarBatidas);
  fixture.componentRef.setInput('dia', '2026-11-11');
  const salvas: Batidas[] = [];
  fixture.componentInstance.salvar.subscribe((b) => salvas.push(b));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const digitar = (id: string, valor: string) => {
    const campo = el.querySelector<HTMLInputElement>('#' + id);
    if (!campo) throw new Error('campo ausente ' + id);
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };
  const salvar = () =>
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Salvar batidas')
      ?.click();
  return { fixture, el, salvas, digitar, salvar };
}

describe('DialogoAjustarBatidas', () => {
  it('título e subtítulo do dia', () => {
    const { el } = montar();
    expect(el.querySelector('h2')?.textContent).toContain('Ajustar 11/11');
    expect(el.textContent).toContain(
      'Qua, 11 de novembro. Dia útil sem nenhuma batida.',
    );
    expect(el.textContent).toContain('Campo sensível');
  });

  it('exige as quatro batidas no formato HH:MM', () => {
    const { fixture, el, salvas, salvar } = montar();
    salvar();
    fixture.detectChanges();
    expect(salvas).toHaveLength(0);
    expect(el.querySelectorAll('.erro')).toHaveLength(4);
    expect(el.textContent).toContain('Horário inválido. Use HH:MM.');
  });

  it('recusa fora de ordem e emite as batidas em ordem, com máscara', () => {
    const { fixture, el, salvas, digitar, salvar } = montar();
    digitar('batida-entrada', '0900');
    digitar('batida-saidaIntervalo', '1200');
    digitar('batida-retorno', '1100');
    digitar('batida-saida', '1800');
    salvar();
    fixture.detectChanges();
    expect(salvas).toHaveLength(0);
    expect(el.textContent).toContain('Os horários precisam estar em ordem');
    digitar('batida-retorno', '1300');
    salvar();
    expect(salvas[0]).toEqual({
      entrada: '09:00',
      saidaIntervalo: '12:00',
      retornoIntervalo: '13:00',
      saida: '18:00',
    });
  });
});
