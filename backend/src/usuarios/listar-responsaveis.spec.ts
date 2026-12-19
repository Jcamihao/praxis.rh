import type { Prisma } from '@prisma/client';
import { listarResponsaveis } from './listar-responsaveis';

const ESCRITORIO = '11111111-1111-4111-8111-111111111111';

describe('listarResponsaveis', () => {
  it('pede so usuarios ativos do escritorio, por nome, com id e nome apenas', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'u1', nome: 'Ana' }]);
    const tx = { usuario: { findMany } } as unknown as Prisma.TransactionClient;
    const lista = await listarResponsaveis(tx, ESCRITORIO);
    expect(findMany).toHaveBeenCalledWith({
      where: { escritorioId: ESCRITORIO, ativo: true },
      orderBy: { nome: 'asc' },
      select: { id: true, nome: true },
    });
    expect(lista).toEqual([{ id: 'u1', nome: 'Ana' }]);
  });
});
