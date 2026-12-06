import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../dominio/perfil';
import { ObterPerfilUseCase } from './obter-perfil.use-case';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

describe('ObterPerfilUseCase', () => {
  const perfil: Perfil = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'e1', nome: 'Escritório' },
    modulos: ['ADMISSAO'],
  };
  const lerPerfil = vi.fn<() => Promise<Perfil>>();

  beforeEach(() => {
    lerPerfil.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: RepositorioSessao, useValue: { perfil: lerPerfil } },
      ],
    });
  });

  it('lê o perfil do servidor e preenche o store', async () => {
    lerPerfil.mockResolvedValue(perfil);

    await expect(
      TestBed.inject(ObterPerfilUseCase).executar(),
    ).resolves.toEqual(perfil);

    expect(TestBed.inject(SessaoStore).perfil()).toEqual(perfil);
  });

  it('sem sessão no servidor, falha e nada entra no store', async () => {
    lerPerfil.mockRejectedValue({
      status: 401,
      mensagem: 'Sua sessão expirou. Entre de novo.',
    });

    await expect(
      TestBed.inject(ObterPerfilUseCase).executar(),
    ).rejects.toBeTruthy();

    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
  });
});
