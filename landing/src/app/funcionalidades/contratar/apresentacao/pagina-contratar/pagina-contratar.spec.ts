import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PaginaContratar } from './pagina-contratar';

describe('PaginaContratar', () => {
  it('mostra o título provisório', () => {
    const fixture = TestBed.createComponent(PaginaContratar);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('h1')?.textContent).toBe('Contratar');
  });
});
