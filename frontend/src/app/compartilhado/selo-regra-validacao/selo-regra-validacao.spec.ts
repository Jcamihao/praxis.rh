import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SeloRegraValidacao } from './selo-regra-validacao';

describe('SeloRegraValidacao', () => {
  const montar = (longo: boolean) => {
    const fixture = TestBed.createComponent(SeloRegraValidacao);
    fixture.componentRef.setInput('longo', longo);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra a pílula curta com a balança e o rótulo escrito', () => {
    const elemento = montar(false);
    expect(elemento.textContent).toContain('Regra em validação');
    expect(elemento.querySelector('prax-pilula-dp')).not.toBeNull();
    expect(elemento.querySelector('svg')).not.toBeNull();
    expect(elemento.querySelector('.nota')).toBeNull();
  });

  it('na versão longa mostra só a nota, sem pílula', () => {
    const elemento = montar(true);
    expect(elemento.textContent).toContain(
      'Valores calculados por regras ainda em validação.',
    );
    expect(elemento.querySelector('prax-pilula-dp')).toBeNull();
  });
});
