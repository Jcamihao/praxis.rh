import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { Prorrogacao } from '../../../dominio/afastamento';
import { DialogoProrrogarAfastamento } from './dialogo-prorrogar-afastamento';

function montar() {
  const fixture = TestBed.createComponent(DialogoProrrogarAfastamento);
  fixture.componentRef.setInput('fimAtual', '08/12/2026');
  fixture.detectChanges();
  const emitidos: Prorrogacao[] = [];
  fixture.componentInstance.prorrogar.subscribe((p) => emitidos.push(p));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function digitar(el: HTMLElement, id: string, valor: string): void {
  const campo = el.querySelector('#' + id) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

const enviar = (el: HTMLElement) =>
  (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();

describe('DialogoProrrogarAfastamento', () => {
  it('explica o fim atual', () => {
    expect(montar().el.textContent).toContain(
      'O fim atual é 08/12/2026. A prorrogação começa depois dele.',
    );
  });

  it('entrega início e fim em AAAA-MM-DD', () => {
    const { fixture, el, emitidos } = montar();
    digitar(el, 'prorrogacao-inicio', '09122026');
    digitar(el, 'prorrogacao-fim', '18122026');
    fixture.detectChanges();
    enviar(el);
    expect(emitidos).toEqual([{ inicio: '2026-12-09', fim: '2026-12-18' }]);
  });

  it('fim antes do novo início mostra erro por campo', () => {
    const { fixture, el, emitidos } = montar();
    digitar(el, 'prorrogacao-inicio', '18122026');
    digitar(el, 'prorrogacao-fim', '09122026');
    fixture.detectChanges();
    enviar(el);
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#prorrogacao-fim-erro')?.textContent).toContain(
      'Fim anterior ao início.',
    );
  });
});
