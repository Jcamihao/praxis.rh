import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioSessao } from './repositorio-sessao';
import { SairUseCase } from './sair.use-case';
import { SessaoStore } from './sessao.store';

describe('SairUseCase', () => {
  const sair = vi.fn<() => Promise<void>>();
  const store = () => TestBed.inject(SessaoStore);

  beforeEach(() => {
    sair.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioSessao, useValue: { sair } }],
    });
    store().definir({
      id: 'u1',
      nome: 'Ana',
      email: 'ana@escritorio.com',
      papel: 'ANALISTA',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: [],
    });
  });

  it('chama o servidor e limpa o store', async () => {
    sair.mockResolvedValue(undefined);

    await TestBed.inject(SairUseCase).executar();

    expect(sair).toHaveBeenCalledTimes(1);
    expect(store().autenticado()).toBe(false);
  });

  it('servidor falhando ainda limpa o store', async () => {
    sair.mockRejectedValue({
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    });

    await expect(TestBed.inject(SairUseCase).executar()).rejects.toBeTruthy();

    expect(store().autenticado()).toBe(false);
  });
});
