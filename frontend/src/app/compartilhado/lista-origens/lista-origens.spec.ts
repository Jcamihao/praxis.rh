import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { ListaOrigens, type OrigemLista } from './lista-origens';

describe('ListaOrigens', () => {
  const montar = (origens: readonly OrigemLista[], total: number) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ListaOrigens);
    fixture.componentRef.setInput('origens', origens);
    fixture.componentRef.setInput('total', total);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra as origens com link quando há rota', () => {
    const elemento = montar(
      [{ rotulo: 'Ponto de 03/11', rota: ['/tempo', 'ponto', 'marcos'] }],
      1,
    );
    const link = elemento.querySelector('a');
    expect(link?.textContent).toContain('Ponto de 03/11');
    expect(link?.getAttribute('href')).toContain('/tempo/ponto/marcos');
    expect(elemento.textContent).not.toContain('e mais');
  });

  it('item sem rota vira texto, não link', () => {
    const elemento = montar(
      [{ rotulo: 'Férias de 03/11 a 07/11', rota: null }],
      1,
    );
    expect(elemento.querySelector('a')).toBeNull();
    expect(elemento.querySelector('.texto')?.textContent).toContain(
      'Férias de 03/11 a 07/11',
    );
  });

  it('mostra "e mais N" quando o total é maior que as origens recebidas', () => {
    const origens = Array.from({ length: 6 }, (_, i) => ({
      rotulo: `Ponto de 0${i + 1}/11`,
      rota: null,
    }));
    const elemento = montar(origens, 140);
    expect(elemento.querySelectorAll('li').length).toBe(7);
    expect(elemento.querySelector('.mais')?.textContent).toContain(
      '… e mais 134',
    );
  });

  it('lista vazia não mostra "e mais" quando total é zero', () => {
    const elemento = montar([], 0);
    expect(elemento.querySelectorAll('li').length).toBe(0);
    expect(elemento.textContent).not.toContain('e mais');
  });
});
