import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { FormularioAfastamento } from '../../../dominio/formularios/formulario-afastamento';
import { DialogoNovoAfastamento } from './dialogo-novo-afastamento';

function montar(aviso: object | null = null) {
  const fixture = TestBed.createComponent(DialogoNovoAfastamento);
  fixture.componentRef.setInput('pessoas', [
    { vinculoId: 'v1', rotulo: 'Ana · Dev · Acme' },
  ]);
  fixture.componentRef.setInput('aviso', aviso);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const emitidos: FormularioAfastamento[] = [];
  fixture.componentInstance.registrar.subscribe((f) => emitidos.push(f));
  return { fixture, el, emitidos };
}

function digitar(el: HTMLElement, seletor: string, valor: string): void {
  const campo = el.querySelector(seletor) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

function escolherPessoaEEspecie(el: HTMLElement): void {
  const select = el.querySelector('select') as HTMLSelectElement;
  select.value = 'v1';
  select.dispatchEvent(new Event('change'));
  (el.querySelector('prax-chips-escolha button') as HTMLButtonElement).click();
}

const botaoSalvar = (el: HTMLElement) =>
  el.querySelector('button[type="submit"]') as HTMLButtonElement;

describe('DialogoNovoAfastamento', () => {
  it('salvar fica desabilitado enquanto faltar campo obrigatório', () => {
    const { fixture, el } = montar();
    expect(botaoSalvar(el).disabled).toBe(true);
    escolherPessoaEEspecie(el);
    fixture.detectChanges();
    expect(botaoSalvar(el).disabled).toBe(true);
    digitar(el, '#afastamento-inicio', '01122026');
    fixture.detectChanges();
    expect(botaoSalvar(el).disabled).toBe(false);
  });

  it('com tudo certo, entrega o formulário', () => {
    const { fixture, el, emitidos } = montar();
    escolherPessoaEEspecie(el);
    digitar(el, '#afastamento-inicio', '01122026');
    fixture.detectChanges();
    botaoSalvar(el).click();
    expect(emitidos).toEqual([
      {
        vinculoId: 'v1',
        especie: 'AUXILIO_DOENCA',
        inicio: '01/12/2026',
        fim: '',
        observacao: '',
      },
    ]);
  });

  it('erro por campo: fim antes do início e observação clínica, ligados por aria-describedby', () => {
    const { fixture, el, emitidos } = montar();
    escolherPessoaEEspecie(el);
    digitar(el, '#afastamento-inicio', '10122026');
    digitar(el, '#afastamento-fim', '01122026');
    digitar(el, '#afastamento-observacao', 'diagnóstico de gripe');
    fixture.detectChanges();
    botaoSalvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#afastamento-fim-erro')?.textContent).toContain(
      'Fim anterior ao início.',
    );
    expect(
      el.querySelector('#afastamento-observacao-erro')?.textContent,
    ).toContain('Observação com conteúdo clínico.');
    expect(
      el.querySelector('#afastamento-fim')?.getAttribute('aria-describedby'),
    ).toBe('afastamento-fim-erro');
    expect(
      el.querySelector('#afastamento-observacao')?.getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('mostra o contador, a ajuda de dado de saúde e o rótulo "Dado de saúde"', () => {
    const { fixture, el } = montar();
    digitar(el, '#afastamento-observacao', 'abc');
    fixture.detectChanges();
    expect(el.textContent).toContain('3/300');
    expect(el.textContent).toContain(
      'Não escreva diagnóstico, CID nem nome de doença. Descreva só o necessário.',
    );
    expect(el.querySelectorAll('prax-rotulo-saude').length).toBe(2);
  });

  it('aviso do servidor aparece em rosa; resultado desconhecido trava o envio', () => {
    const { fixture, el } = montar({
      titulo: 'Afastamento sobreposto.',
      detalhe: 'Ana já tem.',
      desconhecido: false,
    });
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Afastamento sobreposto.',
    );
    expect(el.textContent).toContain('Ana já tem.');
    fixture.componentRef.setInput('aviso', {
      titulo: 'x',
      detalhe: '',
      desconhecido: true,
    });
    escolherPessoaEEspecie(el);
    digitar(el, '#afastamento-inicio', '01122026');
    fixture.detectChanges();
    expect(botaoSalvar(el).disabled).toBe(true);
  });
});
