import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DialogoNovoPedido } from './dialogo-novo-pedido';

/** Preenche um campo pelo DOM, como quem usa a tela. */
function preencher(
  elemento: HTMLElement,
  seletor: string,
  valor: string,
): void {
  const campo = elemento.querySelector<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >(seletor);
  if (!campo) throw new Error(`campo ${seletor} não existe`);
  campo.value = valor;
  campo.dispatchEvent(
    new Event(campo instanceof HTMLSelectElement ? 'change' : 'input'),
  );
}

function montar() {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(DialogoNovoPedido);
  fixture.componentRef.setInput('pessoas', [{ vinculoId: 'v1', nome: 'Ana' }]);
  fixture.detectChanges();
  const emitidos: unknown[] = [];
  fixture.componentInstance.salvar.subscribe((p) => emitidos.push(p));
  const elemento = fixture.nativeElement as HTMLElement;
  const enviar = () => {
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Enviar pedido')
      ?.click();
    fixture.detectChanges();
  };
  return { fixture, elemento, emitidos, enviar };
}

describe('DialogoNovoPedido', () => {
  it('não emite com período invertido e mostra o motivo', () => {
    const { elemento, emitidos, enviar } = montar();
    preencher(elemento, '#pedido-pessoa', 'v1');
    preencher(elemento, '#pedido-inicio', '2026-12-10');
    preencher(elemento, '#pedido-fim', '2026-12-05');
    enviar();
    expect(emitidos).toHaveLength(0);
    expect(elemento.textContent).toContain(
      'O fim não pode ser antes do início.',
    );
  });

  it('pede a pessoa antes de tudo', () => {
    const { elemento, emitidos, enviar } = montar();
    enviar();
    expect(emitidos).toHaveLength(0);
    expect(elemento.textContent).toContain('Escolha uma pessoa.');
  });

  it('emite o pedido válido e omite observação em branco', () => {
    const { elemento, emitidos, enviar } = montar();
    preencher(elemento, '#pedido-pessoa', 'v1');
    preencher(elemento, '#pedido-tipo', 'ATESTADO');
    preencher(elemento, '#pedido-inicio', '2026-12-05');
    preencher(elemento, '#pedido-fim', '2026-12-06');
    preencher(elemento, '#pedido-observacao', '   ');
    enviar();
    expect(emitidos).toEqual([
      {
        vinculoId: 'v1',
        tipo: 'ATESTADO',
        inicio: '2026-12-05',
        fim: '2026-12-06',
      },
    ]);
  });
});
