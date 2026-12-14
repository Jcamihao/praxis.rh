import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { FormularioAso } from '../../../dominio/formularios/formulario-aso';
import { DialogoRegistrarAso } from './dialogo-registrar-aso';

const PESSOAS = [{ vinculoId: 'v1', rotulo: 'Ana Souza · Analista · Acme' }];

function montar(
  extra: { inicial?: Partial<FormularioAso>; correcao?: boolean } = {},
) {
  const fixture = TestBed.createComponent(DialogoRegistrarAso);
  fixture.componentRef.setInput('pessoas', PESSOAS);
  fixture.componentRef.setInput('inicial', extra.inicial ?? null);
  fixture.componentRef.setInput('correcao', extra.correcao ?? false);
  fixture.detectChanges();
  const emitidos: FormularioAso[] = [];
  fixture.componentInstance.registrar.subscribe((f) => emitidos.push(f));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitidos };
}

function digitar(el: HTMLElement, seletor: string, valor: string): void {
  const campo = el.querySelector(seletor) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

function escolher(el: HTMLElement, rotulo: string): void {
  const botao = Array.from(el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === rotulo,
  );
  (botao as HTMLButtonElement).click();
}

const salvar = (el: HTMLElement) =>
  el.querySelector('button[type="submit"]') as HTMLButtonElement;

describe('DialogoRegistrarAso', () => {
  it('começa com salvar desabilitado e libera quando o obrigatório está preenchido', () => {
    const { fixture, el } = montar({ inicial: { vinculoId: 'v1' } });
    expect(salvar(el).disabled).toBe(true);
    escolher(el, 'Periódico');
    escolher(el, 'Apto');
    digitar(el, '#aso-realizadaEm', '16122025');
    digitar(el, '#aso-emissor', 'Dra. Paula, CRM-SP 123456');
    fixture.detectChanges();
    expect(salvar(el).disabled).toBe(false);
  });

  it('entrega o formulário preenchido (datas em dd/mm/aaaa; quem converte é a tela)', () => {
    const { fixture, el, emitidos } = montar({ inicial: { vinculoId: 'v1' } });
    escolher(el, 'Retorno ao trabalho');
    escolher(el, 'Inapto');
    digitar(el, '#aso-realizadaEm', '16122025');
    digitar(el, '#aso-emissor', 'Dra. Paula');
    digitar(el, '#aso-observacao', 'Sem restrição.');
    fixture.detectChanges();
    salvar(el).click();
    expect(emitidos).toEqual([
      {
        vinculoId: 'v1',
        tipo: 'RETORNO',
        realizadaEm: '16/12/2025',
        resultado: 'INAPTO',
        emissor: 'Dra. Paula',
        observacao: 'Sem restrição.',
      },
    ]);
  });

  it('observação com diagnóstico mostra o erro do design e não entrega', () => {
    const { fixture, el, emitidos } = montar({
      inicial: {
        vinculoId: 'v1',
        tipo: 'PERIODICO',
        resultado: 'APTO',
        realizadaEm: '16/12/2025',
        emissor: 'Dra. Paula',
      },
    });
    digitar(el, '#aso-observacao', 'Tem depressão');
    fixture.detectChanges();
    salvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#aso-observacao-erro')?.textContent).toContain(
      'Observação com conteúdo clínico.',
    );
  });

  it('data inexistente mostra "Data inválida"', () => {
    const { fixture, el, emitidos } = montar({
      inicial: {
        vinculoId: 'v1',
        tipo: 'PERIODICO',
        resultado: 'APTO',
        realizadaEm: '31/02/2026',
        emissor: 'X',
      },
    });
    salvar(el).click();
    fixture.detectChanges();
    expect(emitidos).toEqual([]);
    expect(el.querySelector('#aso-realizadaEm-erro')?.textContent).toContain(
      'Data inválida. Use dd/mm/aaaa.',
    );
  });

  it('correção: título, aviso do registro anterior, valores de partida e pessoa travada', () => {
    const { el } = montar({
      correcao: true,
      inicial: {
        vinculoId: 'v1',
        tipo: 'PERIODICO',
        resultado: 'APTO',
        realizadaEm: '16/12/2025',
        emissor: 'Dra. Paula',
        observacao: 'Sem restrição.',
      },
    });
    expect(el.textContent).toContain('Corrigir ASO');
    expect(el.textContent).toContain(
      'O registro anterior fica guardado e marcado como corrigido.',
    );
    expect(salvar(el).textContent).toContain('Salvar correção');
    expect(
      (el.querySelector('#aso-vinculoId') as HTMLSelectElement).disabled,
    ).toBe(true);
    expect((el.querySelector('#aso-emissor') as HTMLInputElement).value).toBe(
      'Dra. Paula',
    );
    expect(salvar(el).disabled).toBe(false);
  });

  it('marca emissor, resultado e observação como Dado de saúde', () => {
    const { el } = montar();
    expect(el.querySelectorAll('prax-rotulo-saude').length).toBe(3);
  });
});
