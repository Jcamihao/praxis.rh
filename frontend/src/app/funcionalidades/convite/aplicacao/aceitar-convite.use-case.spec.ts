import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioConvite } from './repositorio-convite';
import { AceitarConviteUseCase } from './aceitar-convite.use-case';

describe('AceitarConviteUseCase', () => {
  const repositorio = { aceitar: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioConvite, useValue: repositorio }],
    });
  });

  it('repassa token e senha ao repositório', async () => {
    repositorio.aceitar.mockResolvedValue(undefined);
    await TestBed.inject(AceitarConviteUseCase).executar('tok', 'senha-nova-1');
    expect(repositorio.aceitar).toHaveBeenCalledWith('tok', 'senha-nova-1');
  });
});
