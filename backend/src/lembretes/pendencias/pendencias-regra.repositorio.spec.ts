import { PendenciasRegraRepositorio } from './pendencias-regra.repositorio';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const AGORA = new Date('2026-12-10T12:00:00Z');

// Transacao falsa: grava cada chamada para conferir o where e os dados enviados ao Prisma.
function tx() {
  const chamadas: { metodo: string; args: unknown[] }[] = [];
  const registrar =
    (metodo: string, retorno: unknown = { count: 1 }) =>
    (...args: unknown[]) => {
      chamadas.push({ metodo, args });
      return Promise.resolve(retorno);
    };
  const pendenciaRegra = {
    findMany: registrar('findMany', []),
    findFirst: registrar('findFirst', null),
    count: registrar('count', 0),
    createMany: registrar('createMany', { count: 0 }),
    updateMany: registrar('updateMany'),
  };
  const queryRaw = jest.fn(() => Promise.resolve([{ id: 'x' }]));
  return {
    chamadas,
    queryRaw,
    cliente: { pendenciaRegra, $queryRaw: queryRaw } as unknown as Parameters<
      PendenciasRegraRepositorio['listar']
    >[0],
  };
}

const repo = new PendenciasRegraRepositorio();

describe('PendenciasRegraRepositorio: consultas sempre no escritorio', () => {
  it('existentes, listar, contar e buscar filtram por escritorioId', async () => {
    const t = tx();
    await repo.existentesDaOrigem(t.cliente, ESC, 'DOCUMENTO_VENCENDO', ['A']);
    await repo.listar(t.cliente, ESC, 'SUGERIDA', ['CAT_PRAZO'], 100);
    await repo.contar(t.cliente, ESC, 'SUGERIDA', ['CAT_PRAZO']);
    await repo.buscar(t.cliente, ESC, 'p1', ['CAT_PRAZO']);
    for (const c of t.chamadas) {
      expect(JSON.stringify(c.args[0])).toContain(ESC);
    }
    for (const c of t.chamadas.slice(1)) {
      expect(JSON.stringify(c.args[0])).toContain(
        '"origem":{"in":["CAT_PRAZO"]}',
      );
    }
    expect(t.chamadas).toHaveLength(4);
  });

  it('existentes filtra por chaves coletadas OU SUGERIDA da origem (nao carrega o historico todo)', async () => {
    const t = tx();
    await repo.existentesDaOrigem(t.cliente, ESC, 'DOCUMENTO_VENCENDO', [
      'A',
      'B',
    ]);
    const where = (t.chamadas[0].args[0] as { where: unknown }).where;
    expect(where).toEqual({
      escritorioId: ESC,
      origem: 'DOCUMENTO_VENCENDO',
      OR: [{ chave: { in: ['A', 'B'] } }, { estado: 'SUGERIDA' }],
    });
  });

  it('listar pega o teto pedido e ordena por vencimento', async () => {
    const t = tx();
    await repo.listar(t.cliente, ESC, 'ACEITA', ['CAT_PRAZO'], 100);
    const [arg] = t.chamadas[0].args as [{ take: number; orderBy: unknown[] }];
    expect(arg.take).toBe(100);
    expect(arg.orderBy).toEqual([{ venceEm: 'asc' }, { id: 'asc' }]);
  });
});

describe('PendenciasRegraRepositorio: escritas', () => {
  it('criarSugeridas usa skipDuplicates (ON CONFLICT DO NOTHING) e grava SUGERIDA', async () => {
    const t = tx();
    await repo.criarSugeridas(t.cliente, [
      {
        id: 'a',
        escritorioId: ESC,
        origem: 'DOCUMENTO_VENCENDO',
        chave: 'K',
        titulo: 'c',
        venceEm: AGORA,
      },
    ]);
    const [arg] = t.chamadas[0].args as [
      { skipDuplicates: boolean; data: { estado: string }[] },
    ];
    expect(arg.skipDuplicates).toBe(true);
    expect(arg.data[0].estado).toBe('SUGERIDA');
  });

  it('criarSugeridas sem linhas nao toca o banco', async () => {
    const t = tx();
    await repo.criarSugeridas(t.cliente, []);
    expect(t.chamadas).toHaveLength(0);
  });

  it('resolver so toca SUGERIDA do escritorio', async () => {
    const t = tx();
    await repo.resolver(t.cliente, ESC, ['p1'], AGORA);
    const [arg] = t.chamadas[0].args as [
      { where: Record<string, unknown>; data: Record<string, unknown> },
    ];
    expect(arg.where).toEqual({
      escritorioId: ESC,
      id: { in: ['p1'] },
      estado: 'SUGERIDA',
    });
    expect(arg.data).toEqual({ estado: 'RESOLVIDA', resolvidoEm: AGORA });
  });

  it('reabrir so toca RESOLVIDA do escritorio e limpa resolvidoEm', async () => {
    const t = tx();
    await repo.reabrir(t.cliente, ESC, ['r1']);
    const [arg] = t.chamadas[0].args as [
      { where: Record<string, unknown>; data: Record<string, unknown> },
    ];
    expect(arg.where).toEqual({
      escritorioId: ESC,
      id: { in: ['r1'] },
      estado: 'RESOLVIDA',
    });
    expect(arg.data).toEqual({ estado: 'SUGERIDA', resolvidoEm: null });
  });

  it('reabrir sem ids nao toca o banco', async () => {
    const t = tx();
    await repo.reabrir(t.cliente, ESC, []);
    expect(t.chamadas).toHaveLength(0);
  });

  it('temPendenciaAceita consulta ACEITA com o lembrete no escritorio', async () => {
    const t = tx();
    await repo.temPendenciaAceita(t.cliente, ESC, 'L1');
    const [arg] = t.chamadas[0].args as [{ where: Record<string, unknown> }];
    expect(arg.where).toEqual({
      escritorioId: ESC,
      lembreteId: 'L1',
      estado: 'ACEITA',
    });
  });

  it('aceitar e dispensar so mudam SUGERIDA do escritorio, com decisao e referencia', async () => {
    const t = tx();
    await repo.aceitar(t.cliente, ESC, 'p1', 'L1', 'u1', AGORA);
    await repo.dispensar(t.cliente, ESC, 'p2', 'u1', AGORA);
    const [aceita] = t.chamadas[0].args as [{ where: unknown; data: unknown }];
    const [disp] = t.chamadas[1].args as [{ where: unknown; data: unknown }];
    expect(aceita.where).toEqual({
      id: 'p1',
      escritorioId: ESC,
      estado: 'SUGERIDA',
    });
    expect(aceita.data).toEqual({
      estado: 'ACEITA',
      lembreteId: 'L1',
      decididoPorId: 'u1',
      decididoEm: AGORA,
    });
    expect(disp.where).toEqual({
      id: 'p2',
      escritorioId: ESC,
      estado: 'SUGERIDA',
    });
    expect(disp.data).toEqual({
      estado: 'DISPENSADA',
      decididoPorId: 'u1',
      decididoEm: AGORA,
    });
  });
});

describe('PendenciasRegraRepositorio: trava da decisao', () => {
  it('travar usa FOR NO KEY UPDATE filtrado por escritorio', async () => {
    const t = tx();
    const ok = await repo.travar(t.cliente, ESC, 'p1');
    expect(ok).toBe(true);
    const [trecho] = t.queryRaw.mock
      .calls[0] as unknown as TemplateStringsArray[];
    expect(trecho.join('?')).toContain('FOR NO KEY UPDATE');
    expect(trecho.join('?')).toContain('"escritorioId"');
  });

  it('travar sem linha devolve falso', async () => {
    const t = tx();
    t.queryRaw.mockResolvedValueOnce([]);
    expect(await repo.travar(t.cliente, ESC, 'p1')).toBe(false);
  });
});
