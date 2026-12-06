import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LinhaLembrete } from './linha-lembrete';

function montar(entradas: Record<string, unknown>) {
  const fixture = TestBed.createComponent(LinhaLembrete);
  fixture.componentRef.setInput('titulo', 'Cobrar RG');
  fixture.componentRef.setInput('rotuloData', 'Atrasado há 2 dias');
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, linha: fixture.componentInstance };
}

describe('LinhaLembrete', () => {
  it('mostra título, etiqueta com o tom e as duas ações', () => {
    const { el } = montar({ tom: 'atrasado' });
    expect(el.querySelector('.titulo')?.textContent).toBe('Cobrar RG');
    expect(el.querySelector('.etiqueta.atrasado')?.textContent).toContain(
      'Atrasado há 2 dias',
    );
    expect(el.querySelector('[aria-label="Editar lembrete"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Apagar lembrete"]')).not.toBeNull();
  });

  it('a caixa é um checkbox de 44 px com aria-checked', () => {
    const { el } = montar({ concluido: true });
    const caixa = el.querySelector('[role="checkbox"]');
    expect(caixa?.getAttribute('aria-checked')).toBe('true');
    expect(el.querySelector('.titulo.feito')).not.toBeNull();
  });

  it('concluído não oferece editar', () => {
    const { el } = montar({ concluido: true, tom: 'concluido' });
    expect(el.querySelector('[aria-label="Editar lembrete"]')).toBeNull();
    expect(el.querySelector('[aria-label="Apagar lembrete"]')).not.toBeNull();
  });

  it('avisa alternar, editar e apagar', () => {
    const { el, linha } = montar({});
    const alternar = vi.fn();
    const editar = vi.fn();
    const apagar = vi.fn();
    linha.alternar.subscribe(alternar);
    linha.editar.subscribe(editar);
    linha.apagar.subscribe(apagar);
    el.querySelector<HTMLElement>('[role="checkbox"]')?.click();
    el.querySelector<HTMLElement>('[aria-label="Editar lembrete"]')?.click();
    el.querySelector<HTMLElement>('[aria-label="Apagar lembrete"]')?.click();
    expect([alternar, editar, apagar].map((f) => f.mock.calls.length)).toEqual([
      1, 1, 1,
    ]);
  });

  it('em edição parte do texto e da data e envia o que foi digitado', () => {
    const { el, linha } = montar({
      editando: true,
      dataInicial: '05/12/2026',
    });
    const enviado = vi.fn();
    linha.salvar.subscribe(enviado);
    const [titulo, data] = [...el.querySelectorAll<HTMLInputElement>('input')];
    expect(titulo.value).toBe('Cobrar RG');
    expect(data.value).toBe('05/12/2026');
    data.value = '10122026';
    data.dispatchEvent(new Event('input'));
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(enviado).toHaveBeenCalledWith({
      titulo: 'Cobrar RG',
      data: '10122026',
    });
  });

  it('mostra os erros dos campos como alerta', () => {
    const { el } = montar({
      editando: true,
      erroTitulo: 'Escreva o lembrete.',
      erroData: 'Informe a data.',
    });
    const alertas = [...el.querySelectorAll('[role="alert"]')].map((a) =>
      a.textContent?.trim(),
    );
    expect(alertas).toEqual(['Escreva o lembrete.', 'Informe a data.']);
  });
});
