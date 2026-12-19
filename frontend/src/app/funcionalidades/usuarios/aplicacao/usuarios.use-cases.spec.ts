import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioUsuarios } from './repositorio-usuarios';
import {
  AlterarUsuarioUseCase,
  CriarUsuarioUseCase,
  DesativarUsuarioUseCase,
  ReativarUsuarioUseCase,
  ListarResponsaveisUseCase,
  ReenviarConviteUseCase,
} from './usuarios.use-cases';

describe('casos de uso de usuários', () => {
  const repositorio = {
    listar: vi.fn(),
    criar: vi.fn(),
    alterar: vi.fn(),
    reenviarConvite: vi.fn(),
    reativar: vi.fn(),
    listarResponsaveis: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioUsuarios, useValue: repositorio }],
    });
  });

  it('criar tira espaços do nome e do e-mail antes de enviar', async () => {
    repositorio.criar.mockResolvedValue({
      id: 'u1',
      estado: 'PENDENTE',
      email: 'a@b.com',
    });
    await TestBed.inject(CriarUsuarioUseCase).executar({
      nome: '  Ana ',
      email: ' a@b.com ',
      papel: 'ANALISTA',
    });
    expect(repositorio.criar).toHaveBeenCalledWith({
      nome: 'Ana',
      email: 'a@b.com',
      papel: 'ANALISTA',
    });
  });

  it('desativar manda ativo:false no PATCH do usuário', async () => {
    repositorio.alterar.mockResolvedValue(undefined);
    await TestBed.inject(DesativarUsuarioUseCase).executar('u2');
    expect(repositorio.alterar).toHaveBeenCalledWith('u2', { ativo: false });
  });

  it('alterar repassa id e alteração', async () => {
    repositorio.alterar.mockResolvedValue(undefined);
    await TestBed.inject(AlterarUsuarioUseCase).executar('u2', {
      papel: 'ADMIN',
    });
    expect(repositorio.alterar).toHaveBeenCalledWith('u2', { papel: 'ADMIN' });
  });

  it('reenviar convite devolve o estado do recibo', async () => {
    repositorio.reenviarConvite.mockResolvedValue({ estado: 'PENDENTE' });
    const recibo = await TestBed.inject(ReenviarConviteUseCase).executar('u3');
    expect(recibo).toEqual({ estado: 'PENDENTE' });
  });

  it('reativar repassa o id e devolve o estado do recibo', async () => {
    repositorio.reativar.mockResolvedValue({ estado: 'PENDENTE' });
    const recibo = await TestBed.inject(ReativarUsuarioUseCase).executar('u4');
    expect(repositorio.reativar).toHaveBeenCalledWith('u4');
    expect(recibo).toEqual({ estado: 'PENDENTE' });
  });

  it('responsáveis devolve só id e nome da lista', async () => {
    repositorio.listarResponsaveis.mockResolvedValue([
      { id: 'u1', nome: 'Ana' },
    ]);
    const lista = await TestBed.inject(ListarResponsaveisUseCase).executar();
    expect(lista).toEqual([{ id: 'u1', nome: 'Ana' }]);
  });
});
