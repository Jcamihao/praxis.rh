import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioAfastamentos } from './repositorio-afastamentos';
import {
  EncerrarAfastamentoUseCase,
  ListarAfastamentosUseCase,
  ObterPrazoAfastamentoUseCase,
  ProrrogarAfastamentoUseCase,
  RegistrarAfastamentoUseCase,
} from './afastamentos.use-cases';

describe('casos de uso de afastamentos', () => {
  const repositorio = {
    listar: vi.fn(),
    registrar: vi.fn(),
    obterPrazo: vi.fn(),
    encerrar: vi.fn(),
    prorrogar: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioAfastamentos, useValue: repositorio }],
    });
  });

  it('listar repassa o filtro à porta', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    const resultado = await TestBed.inject(ListarAfastamentosUseCase).executar({
      estado: 'aberto',
    });
    expect(repositorio.listar).toHaveBeenCalledWith({ estado: 'aberto' });
    expect(resultado).toEqual({ itens: [], ilegiveis: 0 });
  });

  it('registrar repassa o novo afastamento', async () => {
    const novo = {
      vinculoId: 'v1',
      especie: 'MATERNIDADE' as const,
      inicio: '2026-12-01',
    };
    repositorio.registrar.mockResolvedValue({ id: 'a1' });
    await TestBed.inject(RegistrarAfastamentoUseCase).executar(novo);
    expect(repositorio.registrar).toHaveBeenCalledWith(novo);
  });

  it('obter prazo repassa o id', async () => {
    repositorio.obterPrazo.mockResolvedValue({ id: 'a1' });
    await TestBed.inject(ObterPrazoAfastamentoUseCase).executar('a1');
    expect(repositorio.obterPrazo).toHaveBeenCalledWith('a1');
  });

  it('encerrar repassa id e fim', async () => {
    repositorio.encerrar.mockResolvedValue({ id: 'a1' });
    await TestBed.inject(EncerrarAfastamentoUseCase).executar(
      'a1',
      '2026-12-20',
    );
    expect(repositorio.encerrar).toHaveBeenCalledWith('a1', '2026-12-20');
  });

  it('prorrogar repassa id e período', async () => {
    repositorio.prorrogar.mockResolvedValue({ id: 'a1' });
    await TestBed.inject(ProrrogarAfastamentoUseCase).executar('a1', {
      inicio: '2026-12-21',
      fim: '2027-01-10',
    });
    expect(repositorio.prorrogar).toHaveBeenCalledWith('a1', {
      inicio: '2026-12-21',
      fim: '2027-01-10',
    });
  });

  it('erro da porta sai sem ser engolido', async () => {
    repositorio.encerrar.mockRejectedValue(new Error('conflito'));
    await expect(
      TestBed.inject(EncerrarAfastamentoUseCase).executar('a1', '2026-12-20'),
    ).rejects.toThrow('conflito');
  });
});
