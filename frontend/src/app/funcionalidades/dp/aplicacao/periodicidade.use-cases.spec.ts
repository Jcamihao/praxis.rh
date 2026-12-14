import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioPeriodicidade } from './repositorio-periodicidade';
import {
  ListarOverridesPeriodicidadeUseCase,
  ObterPeriodicidadeAplicavelUseCase,
  RegistrarOverridePeriodicidadeUseCase,
} from './periodicidade.use-cases';

describe('casos de uso de periodicidade', () => {
  const repositorio = {
    aplicavel: vi.fn(),
    listarOverrides: vi.fn(),
    registrarOverride: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioPeriodicidade, useValue: repositorio }],
    });
  });

  it('aplicável repassa a empresa', async () => {
    repositorio.aplicavel.mockResolvedValue({ aplicavel: null, overrides: [] });
    await TestBed.inject(ObterPeriodicidadeAplicavelUseCase).executar('e1');
    expect(repositorio.aplicavel).toHaveBeenCalledWith('e1');
  });

  it('overrides repassam a empresa opcional', async () => {
    repositorio.listarOverrides.mockResolvedValue([]);
    await TestBed.inject(ListarOverridesPeriodicidadeUseCase).executar();
    expect(repositorio.listarOverrides).toHaveBeenCalledWith(undefined);
  });

  it('registrar override repassa o novo', async () => {
    const novo = {
      empresaClienteId: 'e1',
      codigo: 'PERIODICO_EXPOSTO' as const,
      vigenteDesde: '2027-01-01',
    };
    repositorio.registrarOverride.mockResolvedValue({ id: 'o1' });
    await TestBed.inject(RegistrarOverridePeriodicidadeUseCase).executar(novo);
    expect(repositorio.registrarOverride).toHaveBeenCalledWith(novo);
  });
});
