import { randomUUID } from 'node:crypto';
import { SaldoFeriasService } from './saldo-ferias.service';

const dia = (s: string) => new Date(`${s}T00:00:00Z`);

function servico(agora: Date) {
  const tx = {
    vinculo: {
      findFirst: jest.fn(() =>
        Promise.resolve({ dataAdmissao: dia('2024-06-01') }),
      ),
    },
    ausencia: { findMany: jest.fn(() => Promise.resolve([])) },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  return new SaldoFeriasService(tenant as never, () => agora);
}

describe('SaldoFeriasService.saldosEmLote', () => {
  const ESC = randomUUID();
  const vinculos = [
    { id: 'v1', dataAdmissao: '2024-06-01' },
    { id: 'v2', dataAdmissao: '2025-06-01' },
    { id: 'v3', dataAdmissao: '2026-01-01' },
  ];

  it('uma consulta so para todos os vinculos, filtrada pelo escritorio e so por ferias que ocupam', async () => {
    const findMany = jest.fn(() => Promise.resolve([]));
    const svc = servico(new Date('2026-06-01T12:00:00Z'));
    const mapa = await svc.saldosEmLote(
      { ausencia: { findMany } } as never,
      ESC,
      vinculos,
      '2026-06-01',
    );
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: {
        escritorioId: ESC,
        vinculoId: { in: ['v1', 'v2', 'v3'] },
        tipo: 'FERIAS',
      },
    });
    expect([...mapa.keys()]).toEqual(['v1', 'v2', 'v3']);
  });

  it('sem vinculos: mapa vazio e nenhuma consulta', async () => {
    const findMany = jest.fn(() => Promise.resolve([]));
    const mapa = await servico(new Date()).saldosEmLote(
      { ausencia: { findMany } } as never,
      ESC,
      [],
      '2026-06-01',
    );
    expect(mapa.size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('desconta ferias ja ocupadas do saldo (so do vinculo dono)', async () => {
    const dia2 = (s: string) => new Date(`${s}T00:00:00Z`);
    const findMany = jest.fn(() =>
      Promise.resolve([
        {
          vinculoId: 'v1',
          inicio: dia2('2026-03-02'),
          fim: dia2('2026-03-16'),
          situacao: 'REGISTRADA',
        },
      ]),
    );
    const svc = servico(new Date('2026-06-01T12:00:00Z'));
    const mapa = await svc.saldosEmLote(
      { ausencia: { findMany } } as never,
      ESC,
      vinculos.slice(0, 2),
      '2026-06-01',
    );
    const sem = await svc.saldosEmLote(
      { ausencia: { findMany: jest.fn(() => Promise.resolve([])) } } as never,
      ESC,
      vinculos.slice(0, 2),
      '2026-06-01',
    );
    expect(mapa.get('v1')).toBeLessThan(sem.get('v1') as number);
    expect(mapa.get('v2')).toBe(sem.get('v2'));
  });
});

describe('SaldoFeriasService', () => {
  it('usa o dia de Sao Paulo, nao o de UTC (01:00Z de 1/jun ainda e 31/mai em SP)', async () => {
    // Periodo 1 so completa em 2026-05-31: em SP ainda 1 periodo, em UTC (1/jun) seriam 2.
    const r = await servico(new Date('2026-06-01T01:00:00Z')).saldo(
      randomUUID(),
      randomUUID(),
    );
    expect(r.periodos).toHaveLength(1);
    const depois = await servico(new Date('2026-06-01T04:00:00Z')).saldo(
      randomUUID(),
      randomUUID(),
    );
    expect(depois.periodos).toHaveLength(2);
  });
});
