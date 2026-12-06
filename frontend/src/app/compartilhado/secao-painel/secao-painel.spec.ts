import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { Viewport } from '../viewport';
import { SecaoPainel } from './secao-painel';

@Component({
  imports: [SecaoPainel],
  template: `<prax-secao-painel
    idTitulo="titulo-x"
    numero="02"
    titulo="Pedidos"
    resumo="Você decide."
    ><span celular>3 para revisar</span>
    <p class="miolo">conteúdo</p></prax-secao-painel
  >`,
})
class Hospedeiro {}

describe('SecaoPainel', () => {
  const montar = () => {
    const fixture = TestBed.createComponent(Hospedeiro);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('desktop: número, título com ponto azul, resumo sob o título e conteúdo', () => {
    const el = montar();
    expect(el.querySelector('.numero')?.textContent).toBe('02');
    expect(el.querySelector('h2')?.id).toBe('titulo-x');
    expect(el.querySelector('h2')?.textContent?.replace(/\s+/g, '')).toBe(
      'Pedidos.',
    );
    expect(el.querySelector('.resumo')?.textContent).toBe('Você decide.');
    expect(el.querySelector('.corpo .miolo')?.textContent).toBe('conteúdo');
    expect(el.querySelector('.lado')).toBeNull();
    expect(el.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      'titulo-x',
    );
  });

  it('celular: número e título na mesma linha, texto lateral à direita e sem resumo', () => {
    TestBed.inject(Viewport).celular.set(true);
    const el = montar();
    expect(el.querySelector('.topo .grupo .numero')?.textContent).toBe('02');
    expect(el.querySelector('.topo .grupo h2')?.id).toBe('titulo-x');
    expect(el.querySelector('.topo .lado')?.textContent).toBe('3 para revisar');
    expect(el.querySelector('.resumo')).toBeNull();
    expect(el.querySelector('.corpo .miolo')?.textContent).toBe('conteúdo');
  });
});
