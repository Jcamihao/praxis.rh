import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../dominio/perfil';
import { RenovarSessaoUseCase } from './renovar-sessao.use-case';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

describe('RenovarSessaoUseCase', () => {
  const perfil: Perfil = {
    id: 'usuario-1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'escritorio-1', nome: 'Escritorio' },
    modulos: ['ADMISSAO'],
  };
  const repositorio = { renovar: vi.fn<() => Promise<boolean>>() };

  beforeEach(() => {
    repositorio.renovar.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioSessao, useValue: repositorio }],
    });
  });

  it('chamadas simultâneas compartilham uma só renovação', async () => {
    repositorio.renovar.mockResolvedValue(true);
    const useCase = TestBed.inject(RenovarSessaoUseCase);

    const resultados = await Promise.all([
      useCase.executar(),
      useCase.executar(),
    ]);

    expect(resultados).toEqual([true, true]);
    expect(repositorio.renovar).toHaveBeenCalledTimes(1);
  });

  it('depois de concluída, uma nova renovação chama o repositório de novo', async () => {
    repositorio.renovar.mockResolvedValue(true);
    const useCase = TestBed.inject(RenovarSessaoUseCase);

    await useCase.executar();
    await useCase.executar();

    expect(repositorio.renovar).toHaveBeenCalledTimes(2);
  });

  it('renovação recusada limpa o store', async () => {
    repositorio.renovar.mockResolvedValue(false);
    const store = TestBed.inject(SessaoStore);
    store.definir(perfil);

    await expect(TestBed.inject(RenovarSessaoUseCase).executar()).resolves.toBe(
      false,
    );

    expect(store.autenticado()).toBe(false);
  });
});
