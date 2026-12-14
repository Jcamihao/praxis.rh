import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioCats } from './repositorio-cats';
import {
  EnviarCatUseCase,
  ListarCatsUseCase,
  RegistrarCatUseCase,
} from './cats.use-cases';

describe('casos de uso de CAT', () => {
  const repositorio = { listar: vi.fn(), registrar: vi.fn(), enviar: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioCats, useValue: repositorio }],
    });
  });

  it('listar repassa o estado', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarCatsUseCase).executar('aberta');
    expect(repositorio.listar).toHaveBeenCalledWith('aberta');
  });

  it('registrar e enviar repassam os dados', async () => {
    const nova = {
      vinculoId: 'v1',
      ocorridoEm: '2026-12-01T09:15',
      tipo: 'TRABALHO' as const,
      natureza: 'Corte',
    };
    repositorio.registrar.mockResolvedValue({ id: 'c1' });
    await TestBed.inject(RegistrarCatUseCase).executar(nova);
    expect(repositorio.registrar).toHaveBeenCalledWith(nova);

    repositorio.enviar.mockResolvedValue({ id: 'c1' });
    await TestBed.inject(EnviarCatUseCase).executar('c1');
    expect(repositorio.enviar).toHaveBeenCalledWith('c1');
  });
});
