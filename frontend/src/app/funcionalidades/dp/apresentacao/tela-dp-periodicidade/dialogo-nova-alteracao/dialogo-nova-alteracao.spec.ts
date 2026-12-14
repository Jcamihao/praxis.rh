import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { FormularioOverridePeriodicidade } from '../../../dominio/formularios/formulario-periodicidade';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { DialogoNovaAlteracao } from './dialogo-nova-alteracao';

const EMPRESAS = [
  { id: 'e1', nome: 'Acme' },
  { id: 'e2', nome: 'Padaria' },
];

function montar(
  opcoes: { empresas?: typeof EMPRESAS; aviso?: AvisoModalDp | null } = {},
) {
  const fixture = TestBed.createComponent(DialogoNovaAlteracao);
  fixture.componentRef.setInput('empresas', opcoes.empresas ?? EMPRESAS);
  fixture.componentRef.setInput('aviso', opcoes.aviso ?? null);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const emitidos: FormularioOverridePeriodicidade[] = [];
  fixture.componentInstance.registrar.subscribe((f) => emitidos.push(f));
  const salvar = el.querySelector('button[type="submit"]') as HTMLButtonElement;
  return { fixture, el, emitidos, salvar };
}

function escolherEmpresa(el: HTMLElement, id: string): void {
  const select = el.querySelector('#ovr-empresaClienteId') as HTMLSelectElement;
  select.value = id;
  select.dispatchEvent(new Event('change'));
}

function escolherRegra(el: HTMLElement, rotulo: string): void {
  const botao = Array.from(el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === rotulo,
  );
  (botao as HTMLButtonElement).click();
}

function digitarData(el: HTMLElement, valor: string): void {
  const campo = el.querySelector('#ovr-vigenteDesde') as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

describe('DialogoNovaAlteracao', () => {
  it('mostra o aviso de que a alteração não se apaga nem se edita', () => {
    const { el } = montar();
    expect(el.textContent).toContain(
      'Uma alteração não se apaga nem se edita.',
    );
    expect(el.textContent).toContain(
      'Ela vale a partir da data informada, sem mudar ASOs antigos.',
    );
  });

  it('salvar fica desabilitado até empresa, regra e data completa', () => {
    const { fixture, el, salvar } = montar();
    expect(salvar.disabled).toBe(true);
    escolherEmpresa(el, 'e2');
    escolherRegra(el, 'Periódico exposto');
    digitarData(el, '20122026');
    fixture.detectChanges();
    expect(salvar.disabled).toBe(false);
  });

  it('entrega o formulário com a data em dd/mm/aaaa', () => {
    const { fixture, el, emitidos, salvar } = montar();
    escolherEmpresa(el, 'e2');
    escolherRegra(el, 'Periódico padrão');
    digitarData(el, '20122026');
    fixture.detectChanges();
    salvar.click();
    expect(emitidos).toEqual([
      {
        empresaClienteId: 'e2',
        codigo: 'PERIODICO_PADRAO',
        vigenteDesde: '20/12/2026',
      },
    ]);
  });

  it('data inexistente mostra "Data inválida" e não entrega', () => {
    const { fixture, el, emitidos, salvar } = montar();
    escolherEmpresa(el, 'e1');
    escolherRegra(el, 'Periódico padrão');
    digitarData(el, '31022026');
    fixture.detectChanges();
    salvar.click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#ovr-vigenteDesde-erro')?.textContent).toContain(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('empresa única já vem escolhida', () => {
    const { el } = montar({ empresas: [{ id: 'e1', nome: 'Acme' }] });
    expect(
      (el.querySelector('#ovr-empresaClienteId') as HTMLSelectElement).value,
    ).toBe('e1');
  });

  it('resultado desconhecido trava o botão', () => {
    const { fixture, el, salvar } = montar({
      aviso: {
        titulo: 'Não deu para confirmar.',
        detalhe: '',
        desconhecido: true,
      },
    });
    escolherEmpresa(el, 'e2');
    escolherRegra(el, 'Periódico exposto');
    digitarData(el, '20122026');
    fixture.detectChanges();
    expect(salvar.disabled).toBe(true);
  });
});
