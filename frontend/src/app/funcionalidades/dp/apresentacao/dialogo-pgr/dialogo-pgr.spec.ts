import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { FormularioPgr } from '../../dominio/formularios/formulario-pgr';
import { DialogoPgr } from './dialogo-pgr';

const EMPRESAS = [
  { id: 'e1', nome: 'Acme' },
  { id: 'e2', nome: 'Padaria' },
];

function montar(
  extra: { inicial?: Partial<FormularioPgr>; edicao?: boolean } = {},
) {
  const fixture = TestBed.createComponent(DialogoPgr);
  fixture.componentRef.setInput('empresas', EMPRESAS);
  fixture.componentRef.setInput('inicial', extra.inicial ?? null);
  fixture.componentRef.setInput('edicao', extra.edicao ?? false);
  fixture.detectChanges();
  const emitidos: FormularioPgr[] = [];
  fixture.componentInstance.salvar.subscribe((f) => emitidos.push(f));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function digitar(el: HTMLElement, seletor: string, valor: string): void {
  const campo = el.querySelector(seletor) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

function clicar(el: HTMLElement, rotulo: string): void {
  const botao = Array.from(el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === rotulo,
  );
  (botao as HTMLButtonElement).click();
}

const salvar = (el: HTMLElement) =>
  el.querySelector('button[type="submit"]') as HTMLButtonElement;

describe('DialogoPgr', () => {
  it('novo: sem aviso de assinatura, salvar só com empresa, grau e agentes', () => {
    const { fixture, el } = montar();
    expect(el.textContent).toContain('Novo PGR');
    expect(el.textContent).not.toContain('editar invalida a assinatura');
    expect(salvar(el).disabled).toBe(true);
    const select = el.querySelector(
      '#pgr-empresaClienteId',
    ) as HTMLSelectElement;
    select.value = 'e2';
    select.dispatchEvent(new Event('change'));
    clicar(el, 'Grau 3');
    digitar(el, '#pgr-agentes', 'Calor do forno.');
    fixture.detectChanges();
    expect(salvar(el).disabled).toBe(false);
  });

  it('entrega o formulário preenchido', () => {
    const { fixture, el, emitidos } = montar({
      inicial: { empresaClienteId: 'e1' },
    });
    digitar(el, '#pgr-cargo', 'Padeiro');
    clicar(el, 'Grau 2');
    digitar(el, '#pgr-agentes', 'Ruído.');
    fixture.detectChanges();
    salvar(el).click();
    expect(emitidos).toEqual([
      {
        empresaClienteId: 'e1',
        cargo: 'Padeiro',
        risco: 'GRAU_2',
        agentes: 'Ruído.',
      },
    ]);
  });

  it('agentes com diagnóstico mostram o erro do design e não entregam', () => {
    const { fixture, el, emitidos } = montar({
      inicial: { empresaClienteId: 'e1', risco: 'GRAU_1', agentes: 'Covid' },
    });
    salvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#pgr-agentes-erro')?.textContent).toContain(
      'Agentes com conteúdo clínico.',
    );
  });

  it('edição: avisa que editar invalida a assinatura e trava empresa e cargo', () => {
    const { el } = montar({
      edicao: true,
      inicial: {
        empresaClienteId: 'e1',
        cargo: 'Padeiro',
        risco: 'GRAU_3',
        agentes: 'Calor.',
      },
    });
    expect(el.textContent).toContain('Editar PGR');
    expect(el.textContent).toContain(
      'Se este PGR já foi assinado, editar invalida a assinatura. Você poderá assinar de novo.',
    );
    expect(
      (el.querySelector('#pgr-empresaClienteId') as HTMLSelectElement).disabled,
    ).toBe(true);
    expect((el.querySelector('#pgr-cargo') as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(salvar(el).disabled).toBe(false);
  });

  it('marca grau e agentes como Dado de saúde', () => {
    const { el } = montar();
    expect(el.querySelectorAll('prax-rotulo-saude').length).toBe(2);
  });
});
