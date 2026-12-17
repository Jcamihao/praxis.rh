import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioPendenciasDp } from './repositorio-pendencias-dp';
import {
  AceitarPendenciaDpUseCase,
  DispensarPendenciaDpUseCase,
  ListarPendenciasDpUseCase,
} from './pendencias-dp.use-cases';

describe('casos de uso de pendências do DP', () => {
  const repositorio = { listar: vi.fn(), aceitar: vi.fn(), dispensar: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioPendenciasDp, useValue: repositorio }],
    });
  });

  it('listar repassa o estado', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarPendenciasDpUseCase).executar('SUGERIDA');
    expect(repositorio.listar).toHaveBeenCalledWith('SUGERIDA');
  });

  it('aceitar e dispensar repassam o id', async () => {
    repositorio.aceitar.mockResolvedValue({ estado: 'ACEITA' });
    await TestBed.inject(AceitarPendenciaDpUseCase).executar('p1');
    expect(repositorio.aceitar).toHaveBeenCalledWith('p1');

    repositorio.dispensar.mockResolvedValue({ estado: 'DISPENSADA' });
    await TestBed.inject(DispensarPendenciaDpUseCase).executar('p1');
    expect(repositorio.dispensar).toHaveBeenCalledWith('p1');
  });
});
