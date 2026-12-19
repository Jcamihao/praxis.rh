import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioConferencia } from './repositorio-conferencia';
import {
  ListarIndicadoresUseCase,
  ObterConferenciaUseCase,
  RegistrarConferenciaUseCase,
} from './conferencia.use-cases';

describe('casos de uso da conferência', () => {
  const repositorio = {
    obterConferencia: vi.fn(),
    registrar: vi.fn(),
    listarIndicadores: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioConferencia, useValue: repositorio }],
    });
  });

  it('conferência repassa empresa e competência', async () => {
    repositorio.obterConferencia.mockResolvedValue({ checagens: [] });
    await TestBed.inject(ObterConferenciaUseCase).executar('e1', '2027-01');
    expect(repositorio.obterConferencia).toHaveBeenCalledWith('e1', '2027-01');
  });

  it('registro repassa empresa e competência', async () => {
    repositorio.registrar.mockResolvedValue({ competencia: '2027-01' });
    await TestBed.inject(RegistrarConferenciaUseCase).executar('e1', '2027-01');
    expect(repositorio.registrar).toHaveBeenCalledWith('e1', '2027-01');
  });

  it('indicadores repassa a quantidade de meses quando pedida', async () => {
    repositorio.listarIndicadores.mockResolvedValue({ itens: [] });
    await TestBed.inject(ListarIndicadoresUseCase).executar('e1', 6);
    expect(repositorio.listarIndicadores).toHaveBeenCalledWith('e1', 6);
  });
});
