import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../dominio/perfil';
import { EntrarUseCase } from './entrar.use-case';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

describe('EntrarUseCase', () => {
  const perfil: Perfil = {
    id: 'usuario-1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'escritorio-1', nome: 'Escritorio' },
    modulos: ['ADMISSAO'],
  };
  const repositorio = {
    entrar: vi.fn<(email: string, senha: string) => Promise<Perfil>>(),
  };

  beforeEach(() => {
    repositorio.entrar.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioSessao, useValue: repositorio }],
    });
  });

  it('devolve o perfil e preenche o store', async () => {
    repositorio.entrar.mockResolvedValue(perfil);
    const useCase = TestBed.inject(EntrarUseCase);
    const store = TestBed.inject(SessaoStore);

    await expect(
      useCase.executar('ana@escritorio.com', 'senha-123'),
    ).resolves.toEqual(perfil);

    expect(repositorio.entrar).toHaveBeenCalledWith(
      'ana@escritorio.com',
      'senha-123',
    );
    expect(store.perfil()).toEqual(perfil);
    expect(store.autenticado()).toBe(true);
  });

  it('falha de credencial deixa o store vazio e repassa o erro', async () => {
    const erro = { status: 401, mensagem: 'Credenciais invalidas' };
    repositorio.entrar.mockRejectedValue(erro);
    const useCase = TestBed.inject(EntrarUseCase);
    const store = TestBed.inject(SessaoStore);

    await expect(
      useCase.executar('ana@escritorio.com', 'errada'),
    ).rejects.toEqual(erro);

    expect(store.autenticado()).toBe(false);
  });
});
