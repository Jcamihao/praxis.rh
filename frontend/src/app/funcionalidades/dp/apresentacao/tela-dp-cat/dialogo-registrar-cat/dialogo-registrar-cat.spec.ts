import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { FormularioCat } from '../../../dominio/formularios/formulario-cat';
import { DialogoRegistrarCat } from './dialogo-registrar-cat';

const PESSOAS = [
  { vinculoId: 'v1', rotulo: 'Ana Souza · Analista · Acme' },
  { vinculoId: 'v2', rotulo: 'Bruno Lima · Dev · Acme' },
];
const AFASTAMENTOS = [
  { id: 'a1', vinculoId: 'v1', rotulo: '01/12/2026 a 10/12/2026' },
  { id: 'a2', vinculoId: 'v2', rotulo: 'desde 05/12/2026' },
];

function montar() {
  const fixture = TestBed.createComponent(DialogoRegistrarCat);
  fixture.componentRef.setInput('pessoas', PESSOAS);
  fixture.componentRef.setInput('afastamentos', AFASTAMENTOS);
  fixture.detectChanges();
  const emitidos: FormularioCat[] = [];
  fixture.componentInstance.registrar.subscribe((f) => emitidos.push(f));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function digitar(el: HTMLElement, seletor: string, valor: string): void {
  const campo = el.querySelector(seletor) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

function escolherNoSelect(el: HTMLElement, seletor: string, valor: string) {
  const select = el.querySelector(seletor) as HTMLSelectElement;
  select.value = valor;
  select.dispatchEvent(new Event('change'));
}

function clicar(el: HTMLElement, rotulo: string): void {
  const botao = Array.from(el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === rotulo,
  );
  (botao as HTMLButtonElement).click();
}

const salvar = (el: HTMLElement) =>
  el.querySelector('button[type="submit"]') as HTMLButtonElement;

function preencher(
  fixture: ReturnType<typeof montar>['fixture'],
  el: HTMLElement,
) {
  escolherNoSelect(el, '#cat-vinculoId', 'v1');
  digitar(el, '#cat-dataHora', '111220260840');
  clicar(el, 'Trajeto');
  digitar(el, '#cat-natureza', 'Queda na escada');
  fixture.detectChanges();
}

describe('DialogoRegistrarCat', () => {
  it('mostra o aviso de regras em validação e marca a natureza como Dado de saúde', () => {
    const { el } = montar();
    expect(el.textContent).toContain(
      'Prazos calculados por regras ainda em validação.',
    );
    expect(el.querySelectorAll('prax-rotulo-saude').length).toBe(1);
  });

  it('libera salvar só com o obrigatório e aplica a máscara dd/mm/aaaa hh:mm', () => {
    const { fixture, el } = montar();
    expect(salvar(el).disabled).toBe(true);
    preencher(fixture, el);
    expect((el.querySelector('#cat-dataHora') as HTMLInputElement).value).toBe(
      '11/12/2026 08:40',
    );
    expect(salvar(el).disabled).toBe(false);
  });

  it('entrega o formulário (data e hora em dd/mm/aaaa hh:mm; quem converte é a tela)', () => {
    const { fixture, el, emitidos } = montar();
    preencher(fixture, el);
    salvar(el).click();
    expect(emitidos).toEqual([
      {
        vinculoId: 'v1',
        dataHora: '11/12/2026 08:40',
        tipo: 'TRAJE',
        natureza: 'Queda na escada',
        afastamentoId: '',
      },
    ]);
  });

  it('só oferece os afastamentos da pessoa escolhida e solta o escolhido ao trocar de pessoa', () => {
    const { fixture, el, emitidos } = montar();
    preencher(fixture, el);
    const opcoes = () =>
      Array.from(el.querySelectorAll('#cat-afastamentoId option')).map((o) =>
        o.textContent?.trim(),
      );
    expect(opcoes()).toEqual(['Nenhum', '01/12/2026 a 10/12/2026']);
    escolherNoSelect(el, '#cat-afastamentoId', 'a1');
    fixture.detectChanges();
    escolherNoSelect(el, '#cat-vinculoId', 'v2');
    fixture.detectChanges();
    expect(opcoes()).toEqual(['Nenhum', 'desde 05/12/2026']);
    salvar(el).click();
    expect(emitidos[0]?.afastamentoId).toBe('');
  });

  it('natureza com diagnóstico mostra o erro do design e não entrega', () => {
    const { fixture, el, emitidos } = montar();
    preencher(fixture, el);
    digitar(el, '#cat-natureza', 'Depressão');
    fixture.detectChanges();
    salvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#cat-natureza-erro')?.textContent).toContain(
      'Natureza com conteúdo clínico.',
    );
  });

  it('hora inexistente mostra "Data e hora inválidas"', () => {
    const { fixture, el, emitidos } = montar();
    preencher(fixture, el);
    digitar(el, '#cat-dataHora', '111220262560');
    fixture.detectChanges();
    salvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#cat-dataHora-erro')?.textContent).toContain(
      'Data e hora inválidas. Use dd/mm/aaaa hh:mm.',
    );
  });
});
