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
