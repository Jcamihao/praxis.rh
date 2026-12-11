import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PaginaLanding } from './pagina-landing';

describe('PaginaLanding', () => {
  it('mostra o título provisório', () => {
    const fixture = TestBed.createComponent(PaginaLanding);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('h1')?.textContent).toBe('Landing');
  });
});
