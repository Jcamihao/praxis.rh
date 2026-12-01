import { PrismaService } from './prisma.service';
import { TenantPrismaService } from './tenant-prisma.service';

const UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const HASH = 'a'.repeat(64);

function criar() {
  const $transaction = jest.fn();
  const tenant = new TenantPrismaService({
    $transaction,
  } as unknown as PrismaService);
  return { tenant, $transaction };
}

// tx falso que guarda cada set_config chamado (nome da variavel e valor).
function comTx() {
  const { tenant, $transaction } = criar();
  const sets: unknown[][] = [];
  const tx = {
    $queryRaw: jest.fn((s: TemplateStringsArray, ...v: unknown[]) => {
      sets.push([s.join('?'), ...v]);
      return Promise.resolve([]);
    }),
  };
  $transaction.mockImplementation((f: (t: typeof tx) => unknown) => f(tx));
  return { tenant, $transaction, sets };
}

describe('TenantPrismaService (sem banco)', () => {
  it.each(['nao-e-uuid', '', `${UUID}' OR '1'='1`])(
    'run(%j) rejeita sem ecoar o valor e sem abrir transacao',
    async (escritorioId) => {
      const { tenant, $transaction } = criar();
      const erro = await tenant
        .run(escritorioId, () => Promise.resolve(1))
        .catch((e: Error) => e);
      expect(erro).toBeInstanceOf(Error);
      expect((erro as Error).message).toBe('escritorioId invalido');
      expect($transaction).not.toHaveBeenCalled();
    },
  );

  it('usuarioId invalido rejeita sem abrir transacao', async () => {
    const { tenant, $transaction } = criar();
    await expect(
      tenant.run(UUID, () => Promise.resolve(1), { usuarioId: 'x' }),
    ).rejects.toThrow('usuarioId invalido');
    expect($transaction).not.toHaveBeenCalled();
  });

  it('usa timeout 5 s e maxWait 2 s', async () => {
    const { tenant, $transaction } = criar();
    $transaction.mockResolvedValue('ok');
    await expect(tenant.run(UUID, () => Promise.resolve(1))).resolves.toBe(
      'ok',
    );
    expect($transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 5000,
      maxWait: 2000,
    });
  });

  it('timeoutMs sobe o timeout da transacao; valor fora de 1 a 30000 e rejeitado sem abrir transacao', async () => {
    const { tenant, $transaction } = criar();
    $transaction.mockResolvedValue('ok');
    await tenant.run(UUID, () => Promise.resolve(1), { timeoutMs: 20000 });
    expect($transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 20000,
      maxWait: 2000,
    });
    $transaction.mockClear();
    for (const ruim of [0, -1, 30001, 1.5, Number.NaN]) {
      await expect(
        tenant.run(UUID, () => Promise.resolve(1), { timeoutMs: ruim }),
      ).rejects.toThrow('timeoutMs invalido');
    }
    expect($transaction).not.toHaveBeenCalled();
  });

  it('run poe app.current_escritorio_id e, com usuarioId, app.current_usuario_id', async () => {
    const usuarioId = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
    const { tenant, sets } = comTx();
    await tenant.run(UUID, () => Promise.resolve(1), { usuarioId });
    expect(sets.map((s) => [s[0], s[1]])).toEqual([
      [expect.stringContaining('app.current_escritorio_id'), UUID],
      [expect.stringContaining('app.current_usuario_id'), usuarioId],
    ]);
  });

  it('runRefresh rejeita hash invalido sem abrir transacao', async () => {
    const { tenant, $transaction } = criar();
    await expect(
      tenant.runRefresh('A'.repeat(64), () => Promise.resolve(1)),
    ).rejects.toThrow('refreshHash invalido');
    expect($transaction).not.toHaveBeenCalled();
  });

  it('runLogin e runRefresh rejeitam hash/e-mail inválido', async () => {
    const { tenant, $transaction } = criar();
    for (const email of ['', 'nao-e-email', 'a@b', `${'a'.repeat(250)}@x.yz`]) {
      await expect(
        tenant.runLogin(email, () => Promise.resolve(1)),
      ).rejects.toThrow('email invalido');
    }
    for (const hash of ['', 'nao-e-hash', 'A'.repeat(64), 'a'.repeat(63)]) {
      await expect(
        tenant.runRefresh(hash, () => Promise.resolve(1)),
      ).rejects.toThrow('refreshHash invalido');
    }
    expect($transaction).not.toHaveBeenCalled();
  });

  it('runRefresh poe so o hash no contexto e assumirDono valida os ids', async () => {
    const { tenant, sets } = comTx();
    await tenant.runRefresh(HASH, async (_tx, assumirDono) => {
      await assumirDono({
        escritorioId: UUID,
        usuarioId: '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
      });
    });
    expect(sets.map((s) => s[1])).toEqual([
      HASH,
      UUID,
      '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
    ]);

    const outro = comTx();
    await expect(
      outro.tenant.runRefresh(HASH, (_tx, assumirDono) =>
        assumirDono({ escritorioId: 'x', usuarioId: UUID }),
      ),
    ).rejects.toThrow('dono da sessao invalido');
    expect(outro.sets).toHaveLength(1);
  });
});
