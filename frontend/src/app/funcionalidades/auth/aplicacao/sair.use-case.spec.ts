import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioSessao } from './repositorio-sessao';
import { SairUseCase } from './sair.use-case';
import { SessaoStore } from './sessao.store';

describe('SairUseCase', () => {
  const sair = vi.fn<() => Promise<void>>();
  const sairDeTodos = vi.fn<() => Promise<void>>();
  const store = () => TestBed.inject(SessaoStore);

  beforeEach(() => {
    sair.mockReset();
    sairDeTodos.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: RepositorioSessao, useValue: { sair, sairDeTodos } },
      ],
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

  it('em todos os dispositivos chama sairDeTodos e limpa o store', async () => {
    sairDeTodos.mockResolvedValue(undefined);

    await TestBed.inject(SairUseCase).executar(true);

    expect(sairDeTodos).toHaveBeenCalledTimes(1);
    expect(sair).not.toHaveBeenCalled();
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
