import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DialogoEncerrarAfastamento } from './dialogo-encerrar-afastamento';

function montar() {
  const fixture = TestBed.createComponent(DialogoEncerrarAfastamento);
  fixture.componentRef.setInput('inicioIso', '2026-12-01');
  fixture.detectChanges();
  const emitidos: string[] = [];
  fixture.componentInstance.encerrar.subscribe((f) => emitidos.push(f));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function digitar(el: HTMLElement, valor: string): void {
  const campo = el.querySelector('input') as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

describe('DialogoEncerrarAfastamento', () => {
  it('entrega a data em AAAA-MM-DD', () => {
    const { fixture, el, emitidos } = montar();
    digitar(el, '08122026');
    fixture.detectChanges();
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(emitidos).toEqual(['2026-12-08']);
  });

  it('fim antes do início mostra o erro do design e não entrega', () => {
    const { fixture, el, emitidos } = montar();
    digitar(el, '30112026');
    fixture.detectChanges();
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#encerrar-fim-erro')?.textContent).toContain(
      'Fim anterior ao início.',
    );
  });

  it('data que não existe mostra "Data inválida"', () => {
    const { fixture, el } = montar();
    digitar(el, '31022026');
    fixture.detectChanges();
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('#encerrar-fim-erro')?.textContent).toContain(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('salvar começa desabilitado', () => {
    const { el } = montar();
    expect(
      (el.querySelector('button[type="submit"]') as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
