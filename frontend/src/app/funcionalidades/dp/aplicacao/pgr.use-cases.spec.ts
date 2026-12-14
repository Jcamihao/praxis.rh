import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioPgr } from './repositorio-pgr';
import {
  AssinarPgrUseCase,
  AtualizarPgrUseCase,
  ListarPgrUseCase,
  ObterSituacaoAssinaturaPgrUseCase,
  RegistrarPgrUseCase,
} from './pgr.use-cases';

describe('casos de uso de PGR', () => {
  const repositorio = {
    listar: vi.fn(),
    registrar: vi.fn(),
    atualizar: vi.fn(),
    situacaoAssinatura: vi.fn(),
    assinar: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioPgr, useValue: repositorio }],
    });
  });

  it('listar repassa a empresa', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarPgrUseCase).executar('e1');
    expect(repositorio.listar).toHaveBeenCalledWith('e1');
  });

  it('registrar e atualizar repassam os dados', async () => {
    const novo = {
      empresaClienteId: 'e1',
      risco: 'GRAU_1' as const,
      agentes: 'Nenhum',
    };
    repositorio.registrar.mockResolvedValue({ id: 'p1' });
    await TestBed.inject(RegistrarPgrUseCase).executar(novo);
    expect(repositorio.registrar).toHaveBeenCalledWith(novo);

    repositorio.atualizar.mockResolvedValue({ id: 'p1' });
    await TestBed.inject(AtualizarPgrUseCase).executar('p1', {
      risco: 'GRAU_2',
    });
    expect(repositorio.atualizar).toHaveBeenCalledWith('p1', {
      risco: 'GRAU_2',
    });
  });

  it('situação e assinar repassam o id e o hash', async () => {
    repositorio.situacaoAssinatura.mockResolvedValue({
      hashAtual: 'h',
      assinatura: null,
    });
    await TestBed.inject(ObterSituacaoAssinaturaPgrUseCase).executar('p1');
    expect(repositorio.situacaoAssinatura).toHaveBeenCalledWith('p1');

    repositorio.assinar.mockResolvedValue({ id: 's1' });
    await TestBed.inject(AssinarPgrUseCase).executar('p1', 'h');
    expect(repositorio.assinar).toHaveBeenCalledWith('p1', 'h');
  });
});
