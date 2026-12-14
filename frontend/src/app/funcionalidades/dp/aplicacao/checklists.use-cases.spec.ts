import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioChecklists } from './repositorio-checklists';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from './checklists.use-cases';

describe('casos de uso de checklist', () => {
  const repositorio = { listar: vi.fn(), marcarPasso: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioChecklists, useValue: repositorio }],
    });
  });

  it('listar repassa o evento', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarChecklistsUseCase).executar('ADMISSAO');
    expect(repositorio.listar).toHaveBeenCalledWith('ADMISSAO');
  });

  it('marcar passo repassa checklist, código e feito', async () => {
    repositorio.marcarPasso.mockResolvedValue({ codigo: 'BENEFICIOS' });
    await TestBed.inject(MarcarPassoChecklistUseCase).executar(
      'c1',
      'BENEFICIOS',
      false,
    );
    expect(repositorio.marcarPasso).toHaveBeenCalledWith(
      'c1',
      'BENEFICIOS',
      false,
    );
  });
});
