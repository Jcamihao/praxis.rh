import { saldoFerias } from '../regras';

describe('ausencia COLETIVA no saldo de ferias', () => {
  const admissao = '2026-01-01';
  const hoje = '2026-06-01';

  it('proporcional (menos de 12 meses) nao quebra e nao debita', () => {
    const periodos = saldoFerias(admissao, hoje, [
      {
        inicio: '2026-03-10',
        fim: '2026-03-20',
        situacao: 'PREVISTA',
        origem: 'COLETIVA',
      },
    ]);
    expect(periodos).toEqual(saldoFerias(admissao, hoje, []));
  });

  it('integral (12 meses ou mais) debita como ausencia comum', () => {
    const periodos = saldoFerias('2025-03-01', '2026-06-01', [
      {
        inicio: '2026-03-10',
        fim: '2026-03-20',
        situacao: 'PREVISTA',
        origem: 'COLETIVA',
      },
    ]);
    expect(periodos[0].previsto).toBe(11);
    expect(periodos[0].saldo).toBe(19);
  });
});
