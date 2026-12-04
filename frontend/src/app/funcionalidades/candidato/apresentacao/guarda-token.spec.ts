import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenDoLink } from '../aplicacao/token-do-link';
import { capturarTokenDoLink } from './guarda-token';

const SEGREDO = 'TOKEN-SECRETO-DE-TESTE-0123456789';

@Component({ template: '<p>destino</p>', standalone: true })
class Destino {}

const rotas: Routes = [
  {
    path: 'admissao/:token',
    canActivate: [capturarTokenDoLink],
    component: Destino,
  },
  { path: 'admissao', component: Destino },
];

describe('capturarTokenDoLink', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(rotas)] });
    harness = await RouterTestingHarness.create();
  });

  it('guarda o token e a rota vai para /admissao sem o token no Router nem na barra', async () => {
    const location = TestBed.inject(Location);
    const go = vi.spyOn(location, 'go');
    const replace = vi.spyOn(location, 'replaceState');

    await harness.navigateByUrl(`/admissao/${SEGREDO}`, Destino);

    expect(TestBed.inject(TokenDoLink).obter()).toBe(SEGREDO);
    expect(TestBed.inject(Router).url).toBe('/admissao');
    expect(location.path()).not.toContain(SEGREDO);
    expect(go.mock.calls.flat().join(' ')).not.toContain(SEGREDO);
    expect(replace.mock.calls.flat().join(' ')).not.toContain(SEGREDO);
  });

  it('a troca de rota substitui a entrada do histórico, não empilha', async () => {
    const replace = vi.spyOn(TestBed.inject(Location), 'replaceState');

    await harness.navigateByUrl(`/admissao/${SEGREDO}`, Destino);

    expect(replace).toHaveBeenCalledWith(
      '/admissao',
      expect.anything(),
      expect.anything(),
    );
  });

  it('sem token na rota, nada entra na memória e a rota fica em /admissao', async () => {
    await harness.navigateByUrl('/admissao', Destino);

    expect(TestBed.inject(TokenDoLink).obter()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/admissao');
  });
});
