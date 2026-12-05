import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Icone } from './icone';

describe('Icone', () => {
  it('desenha o ícone pedido e o esconde dos leitores de tela', () => {
    const fixture = TestBed.createComponent(Icone);
    fixture.componentRef.setInput('nome', 'busca');
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelector('circle')).not.toBeNull();
  });
});
