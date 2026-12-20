import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioCalendario } from './repositorio-calendario';
import {
  DefinirEstadoObrigacaoUseCase,
  DefinirResponsavelObrigacaoUseCase,
  ObterPainelCalendarioUseCase,
} from './calendario.use-cases';

describe('casos de uso do calendário', () => {
  const repositorio = {
    obterPainel: vi.fn(),
    definirEstado: vi.fn(),
    definirResponsavel: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioCalendario, useValue: repositorio }],
    });
  });

  it('painel repassa empresa e competência', async () => {
    repositorio.obterPainel.mockResolvedValue({ linhas: [] });
    await TestBed.inject(ObterPainelCalendarioUseCase).executar(
      'e1',
      '2027-01',
    );
    expect(repositorio.obterPainel).toHaveBeenCalledWith('e1', '2027-01');
  });

  it('estado repassa a obrigação e o novo estado', async () => {
    repositorio.definirEstado.mockResolvedValue({ codigo: 'GPS' });
    await TestBed.inject(DefinirEstadoObrigacaoUseCase).executar(
      'e1',
      '2027-01',
      'GPS',
      'CONFERIDO',
    );
    expect(repositorio.definirEstado).toHaveBeenCalledWith(
      'e1',
      '2027-01',
      'GPS',
      'CONFERIDO',
    );
  });

  it('responsável repassa null para limpar', async () => {
    repositorio.definirResponsavel.mockResolvedValue({ codigo: 'GPS' });
    await TestBed.inject(DefinirResponsavelObrigacaoUseCase).executar(
      'e1',
      '2027-01',
      'GPS',
      null,
    );
    expect(repositorio.definirResponsavel).toHaveBeenCalledWith(
      'e1',
      '2027-01',
      'GPS',
      null,
    );
  });
});
