import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Viewport } from './viewport';

describe('Viewport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sem matchMedia vale desktop', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(TestBed.inject(Viewport).celular()).toBe(false);
  });

  it('acompanha a consulta de celular e as mudanças de largura', () => {
    let ouvinte: (e: { matches: boolean }) => void = () => undefined;
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: true,
      media: consulta,
      addEventListener: (_: string, fn: typeof ouvinte) => (ouvinte = fn),
    }));
    const viewport = TestBed.inject(Viewport);
    expect(viewport.celular()).toBe(true);
    ouvinte({ matches: false });
    expect(viewport.celular()).toBe(false);
  });
});
