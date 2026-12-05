import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChipsEscolha } from './chips-escolha';

function montar(valor: string | null = 'b') {
  const fixture = TestBed.createComponent(ChipsEscolha);
  fixture.componentRef.setInput('opcoes', [
    { valor: 'a', rotulo: 'Alfa' },
    { valor: 'b', rotulo: 'Beta' },
  ]);
  fixture.componentRef.setInput('valor', valor);
  fixture.componentRef.setInput('rotulo', 'Letra');
  fixture.detectChanges();
  return fixture;
}

describe('ChipsEscolha', () => {
  it('marca só a opção escolhida e expõe o grupo de rádio', () => {
    const elemento = montar().nativeElement as HTMLElement;
    expect(
      elemento.querySelector('[role="radiogroup"]')?.getAttribute('aria-label'),
    ).toBe('Letra');
    const marcas = [...elemento.querySelectorAll('button')].map((b) =>
      b.getAttribute('aria-checked'),
    );
    expect(marcas).toEqual(['false', 'true']);
  });

  it('emite o valor ao clicar', () => {
    const fixture = montar();
    const emitidos: string[] = [];
    fixture.componentInstance.mudou.subscribe((v) => emitidos.push(v));
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    expect(emitidos).toEqual(['a']);
  });
});
