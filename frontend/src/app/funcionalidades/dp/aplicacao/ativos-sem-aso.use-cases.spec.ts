import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioSaudeDp } from './repositorio-saude-dp';
import { ListarAtivosSemAsoUseCase } from './ativos-sem-aso.use-cases';

describe('ListarAtivosSemAsoUseCase', () => {
  const repositorio = { ativosSemAso: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioSaudeDp, useValue: repositorio }],
    });
  });

  it('devolve a lista da porta', async () => {
    repositorio.ativosSemAso.mockResolvedValue({ itens: [], total: 0 });
    expect(await TestBed.inject(ListarAtivosSemAsoUseCase).executar()).toEqual({
      itens: [],
      total: 0,
    });
  });
});
