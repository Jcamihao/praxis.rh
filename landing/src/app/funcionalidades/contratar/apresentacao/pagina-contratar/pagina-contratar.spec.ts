import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { PaginaContratar } from './pagina-contratar';

describe('PaginaContratar', () => {
  it('monta cabeçalho, formulário e rodapé com o texto da referência', () => {
    const fixture = TestBed.createComponent(PaginaContratar);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelector('h1')?.textContent).toBe('Contratar.');
    expect(raiz.querySelector('a.skip')?.textContent).toBe(
      'Pular para o formulário',
    );
    expect(raiz.querySelector('header#topo-nav .nav-login')).not.toBeNull();
    expect(raiz.querySelector('form#form-contratar')).not.toBeNull();
    expect(raiz.querySelector('footer a.logo')?.getAttribute('href')).toBe(
      '../',
    );
  });

  it('define título, descrição e noindex', () => {
    TestBed.createComponent(PaginaContratar);
    expect(TestBed.inject(Title).getTitle()).toBe('Contratar · Praxis RH');
    const meta = TestBed.inject(Meta);
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(meta.getTag('name="description"')?.content).toBe(
      'Envie os dados da sua empresa para abrirmos a sua conta no Praxis RH.',
    );
  });
});
