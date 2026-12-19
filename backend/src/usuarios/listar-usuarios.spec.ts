import type { Prisma } from '@prisma/client';
import { listarUsuarios } from './listar-usuarios';

const ESCRITORIO = '11111111-1111-4111-8111-111111111111';
const AGORA = new Date('2026-12-20T12:00:00Z');

function montarTx() {
  const usuarios = jest.fn().mockResolvedValue([
    {
      id: 'u1',
      nome: 'Ana',
      email: 'ana@x.test',
      papel: 'ANALISTA',
      ativo: false,
      desativadoEm: null,
      criadoEm: AGORA,
    },
  ]);
  const convites = jest
    .fn()
    .mockResolvedValue([{ usuarioId: 'u1', expiraEm: AGORA }]);
  const tx = {
    usuario: { findMany: usuarios },
    conviteUsuario: { findMany: convites },
  } as unknown as Prisma.TransactionClient;
  return { tx, usuarios, convites };
}

describe('listarUsuarios', () => {
  it('filtra usuarios e convites pelo escritorio do token (alem do RLS), por nome', async () => {
    const { tx, usuarios, convites } = montarTx();
    await listarUsuarios(tx, ESCRITORIO, AGORA);
    expect(usuarios).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { escritorioId: ESCRITORIO },
        orderBy: { nome: 'asc' },
      }),
    );
    expect(convites).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ escritorioId: ESCRITORIO }) as unknown,
      }),
    );
  });

  it('nunca pede nem devolve senhaHash ou hash de convite', async () => {
    const { tx, usuarios, convites } = montarTx();
    const lista = await listarUsuarios(tx, ESCRITORIO, AGORA);
    const pedido = JSON.stringify([
      usuarios.mock.calls[0],
      convites.mock.calls[0],
    ]);
    expect(pedido).not.toMatch(/senhaHash|hashToken/);
    expect(JSON.stringify(lista)).not.toMatch(/senhaHash|hashToken/);
    expect(lista[0]).toMatchObject({
      estado: 'PENDENTE',
      conviteExpiraEm: AGORA,
    });
  });
});
