import { randomUUID } from 'node:crypto';
import { ResumoAusenciasService } from './resumo-ausencias.service';

const AGORA = new Date('2026-06-01T15:00:00Z');
const dia = (s: string) => new Date(`${s}T00:00:00Z`);

// Vinculos: N ativos + 1 desligado. Ferias: uma por vinculo ativo (periodo 0 ja concluido em 2026).
function montar(n: number, agora: Date = AGORA, admissao = '2024-01-15') {
  const vinculos = Array.from({ length: n }, (_, i) => ({
    id: `v${i}`,
    dataAdmissao: dia(admissao),
    dataDesligamento: i === n - 1 ? dia('2025-06-30') : null,
  }));
  const ferias = vinculos
    .filter((v) => v.dataDesligamento === null)
    .map((v, i) => ({
      vinculoId: v.id,
      inicio: dia('2025-02-01'),
      fim: dia(i % 2 === 0 ? '2025-02-10' : '2025-02-20'),
      situacao: 'REGISTRADA',
    }));
  const tx = {
    vinculo: { findMany: jest.fn(() => Promise.resolve(vinculos)) },
    ausencia: {
      findMany: jest.fn(() => Promise.resolve(ferias)),
      count: jest.fn(() => Promise.resolve(2)),
    },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  // where da n-esima contagem (0 = pedidos, 1 = ferias agora, 2 = atestado agora).
  const onde = (n: number) =>
    (tx.ausencia.count.mock.calls[n] as unknown as [{ where: object }])[0]
      .where;
  return {
    service: new ResumoAusenciasService(tenant as never, () => agora),
    tx,
    onde,
  };
}

describe('ResumoAusenciasService.saldos', () => {
  it('lote: uma consulta de vinculos e uma de ferias, sem importar quantos vinculos (sem N+1)', async () => {
    const pequeno = montar(3);
    await pequeno.service.saldos(randomUUID(), {});
    const grande = montar(200);
    await grande.service.saldos(randomUUID(), {});
    for (const t of [pequeno.tx, grande.tx]) {
      expect(t.vinculo.findMany).toHaveBeenCalledTimes(1);
      expect(t.ausencia.findMany).toHaveBeenCalledTimes(1);
      expect(t.ausencia.count).not.toHaveBeenCalled();
    }
  });

  it('soma o saldo dos periodos abertos; so vinculo ativo; so saldo > 0; ordem desc', async () => {
    const { service } = montar(3);
    const r = await service.saldos(randomUUID(), {});
    // Admissao 2024-01-15, hoje 2026-06-01: periodos 0 e 1 completos. Ferias de 2025-02 contam no periodo 0.
    // v0 usou 10 dias do periodo 0 (20 + 30 = 50). v1 usou 20 (10 + 30 = 40). v2 esta desligado: fora.
    expect(r.itens).toEqual([
      { vinculoId: 'v0', saldoDias: 50 },
      { vinculoId: 'v1', saldoDias: 40 },
    ]);
  });

  it('limite padrao 4 e teto pelo limite informado', async () => {
    const { service } = montar(20);
    expect(
      (await service.saldos(randomUUID(), {})).itens.length,
    ).toBeLessThanOrEqual(4);
    expect(
      (await service.saldos(randomUUID(), { limite: 2 })).itens,
    ).toHaveLength(2);
  });

  it('filtro de empresa vai para as duas consultas', async () => {
    const { service, tx } = montar(2);
    const esc = randomUUID();
    const empresa = randomUUID();
    await service.saldos(esc, { empresaClienteId: empresa });
    expect(tx.vinculo.findMany).toHaveBeenCalledWith({
      where: { escritorioId: esc, empresaClienteId: empresa },
      select: { id: true, dataAdmissao: true, dataDesligamento: true },
    });
    expect(tx.ausencia.findMany).toHaveBeenCalledWith({
      where: {
        escritorioId: esc,
        tipo: 'FERIAS',
        situacao: { in: ['PREVISTA', 'REGISTRADA'] },
        vinculo: { empresaClienteId: empresa },
      },
      select: {
        vinculoId: true,
        inicio: true,
        fim: true,
        situacao: true,
        origem: true,
      },
    });
  });

  it('vinculo desligado e vinculo de saldo zero ficam fora', async () => {
    const { service } = montar(2);
    const r = await service.saldos(randomUUID(), {});
    expect(r.itens.map((i) => i.vinculoId)).toEqual(['v0']);
  });

  it('usa o dia de Sao Paulo, nao o de UTC (22h de 01/06 em SP = 02/06 em UTC)', async () => {
    const noite = new Date('2026-06-02T01:00:00Z');
    // Admissao 2025-06-02: o primeiro periodo so completa em 02/06/2026 (SP ainda e 01/06).
    const { service, tx } = montar(2, noite, '2025-06-02');
    tx.ausencia.findMany.mockImplementation(() => Promise.resolve([]));
    expect((await service.saldos(randomUUID(), {})).itens).toEqual([]);
  });
});

describe('ResumoAusenciasService.resumo', () => {
  it('conta pedidos pendentes, ferias agora e atestado agora em consultas de contagem', async () => {
    const { service, tx } = montar(1);
    const esc = randomUUID();
    const r = await service.resumo(esc, {});
    expect(r).toEqual({ pedidos: 2, emFeriasAgora: 2, comAtestadoAgora: 2 });
    expect(tx.ausencia.count).toHaveBeenCalledTimes(3);
    expect(tx.ausencia.count).toHaveBeenNthCalledWith(1, {
      where: { escritorioId: esc, origem: 'PEDIDO', situacao: 'PEDIDA' },
    });
  });

  it('"agora" usa o dia de Sao Paulo, nao o de UTC', async () => {
    const noite = new Date('2026-06-02T01:00:00Z');
    const { service, onde } = montar(1, noite);
    await service.resumo(randomUUID(), {});
    expect(onde(1)).toMatchObject({
      inicio: { lte: dia('2026-06-01') },
      fim: { gte: dia('2026-06-01') },
    });
  });

  it('"agora" so conta periodos que ocupam o vinculo (PREVISTA e REGISTRADA)', async () => {
    const { service, onde } = montar(1);
    await service.resumo(randomUUID(), {});
    for (const n of [1, 2]) {
      expect(onde(n)).toMatchObject({
        situacao: { in: ['PREVISTA', 'REGISTRADA'] },
      });
    }
  });
});
