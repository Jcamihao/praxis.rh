import { reativarUsuario } from './reativar-usuario';

const dados = { escritorioId: 'e1', atorId: 'a1', alvoId: 'u1' };
const AGORA = new Date('2027-01-01T12:00:00.000Z');

function montarTx(admins: number, alvo: unknown) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    $queryRaw: jest.fn().mockResolvedValue(alvo ? [alvo] : []),
    usuario: {
      count: jest.fn().mockResolvedValue(admins),
      updateMany: jest.fn(),
    },
    sessao: { updateMany: jest.fn() },
  };
  return tx;
}
const auditoria = { registrar: jest.fn() };

describe('reativarUsuario', () => {
  it('ator que nao e mais ADMIN ativo: SEM_PERMISSAO e nada e gravado', async () => {
    const tx = montarTx(0, { id: 'u1', ativo: false, desativadoEm: AGORA });
    const r = await reativarUsuario(tx as never, auditoria, dados, AGORA);
    expect(r).toEqual({ tipo: 'SEM_PERMISSAO' });
    expect(tx.usuario.updateMany).not.toHaveBeenCalled();
    expect(tx.sessao.updateMany).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('alvo ausente: NAO_ENCONTRADO; alvo ATIVO: NAO_DESATIVADO; sem escrita', async () => {
    const ausente = montarTx(1, null);
    expect(
      await reativarUsuario(ausente as never, auditoria as never, dados, AGORA),
    ).toEqual({ tipo: 'NAO_ENCONTRADO' });
    const ativo = montarTx(1, { id: 'u1', ativo: true, desativadoEm: null });
    expect(
      await reativarUsuario(ativo as never, auditoria as never, dados, AGORA),
    ).toEqual({ tipo: 'NAO_DESATIVADO' });
    expect(ativo.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('trava de usuarios vem antes de qualquer leitura', async () => {
    const tx = montarTx(0, null);
    await reativarUsuario(tx as never, auditoria, dados, AGORA);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.usuario.count.mock.invocationCallOrder[0],
    );
  });
});
