import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SecaoEditorial } from './secao-editorial';

@Component({
  imports: [SecaoEditorial],
  template: `<prax-secao-editorial
    idTitulo="titulo-x"
    numero="01"
    titulo="Cadastro"
    resumo="Quem é a pessoa."
    [comLinha]="true"
    ><p class="miolo">conteúdo</p></prax-secao-editorial
  >`,
})
class Hospedeiro {}

describe('SecaoEditorial', () => {
  it('mostra número, título com ponto azul, resumo e o conteúdo projetado', () => {
    const fixture = TestBed.createComponent(Hospedeiro);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.numero')?.textContent).toBe('01');
    const titulo = el.querySelector('h2') as HTMLElement;
    expect(titulo.id).toBe('titulo-x');
    expect(titulo.textContent?.replace(/\s+/g, '')).toBe('Cadastro.');
    expect(el.querySelector('.ponto')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(el.querySelector('.resumo')?.textContent).toBe('Quem é a pessoa.');
    expect(el.querySelector('.corpo .miolo')?.textContent).toBe('conteúdo');
    expect(el.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      'titulo-x',
    );
    expect(el.querySelector('section.com-linha')).not.toBeNull();
  });
});
