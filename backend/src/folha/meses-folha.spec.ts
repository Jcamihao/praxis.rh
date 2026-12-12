import {
  anosCompletosDe,
  CODIGOS_VARIAVEIS_DECIMO,
  diasDeVinculoNoMes,
  mesesDoVinculo,
} from './meses-folha';

describe('diasDeVinculoNoMes', () => {
  it('mes inteiro sem desligamento usa todos os dias do mes', () => {
    expect(diasDeVinculoNoMes('2025-01-02', null, 2026, 2)).toBe(28);
    expect(diasDeVinculoNoMes('2025-01-02', null, 2028, 2)).toBe(29);
    expect(diasDeVinculoNoMes('2025-01-02', null, 2026, 1)).toBe(31);
  });

  it('admissao e desligamento dentro do mes cortam as pontas', () => {
    expect(diasDeVinculoNoMes('2026-03-10', null, 2026, 3)).toBe(22);
    expect(diasDeVinculoNoMes('2025-01-02', '2026-03-15', 2026, 3)).toBe(15);
    expect(diasDeVinculoNoMes('2026-03-10', '2026-03-15', 2026, 3)).toBe(6);
  });

  it('mes fora da janela do vinculo devolve zero', () => {
    expect(diasDeVinculoNoMes('2026-05-02', null, 2026, 3)).toBe(0);
    expect(diasDeVinculoNoMes('2025-01-02', '2026-01-15', 2026, 3)).toBe(0);
  });
});

describe('anosCompletosDe', () => {
  it('so conta aniversario ja passado na data', () => {
    expect(anosCompletosDe('2024-05-10', '2025-05-09')).toBe(0);
    expect(anosCompletosDe('2024-05-10', '2025-05-10')).toBe(1);
    expect(anosCompletosDe('2024-05-10', '2027-09-01')).toBe(3);
  });

  it('aniversario de 29 de fevereiro encurta para 28 no ano nao bissexto', () => {
    expect(anosCompletosDe('2024-02-29', '2025-02-28')).toBe(1);
    expect(anosCompletosDe('2024-02-29', '2028-02-29')).toBe(4);
  });
});

type LinhaMock = {
  competencia: { mes: number };
  verbas: { valor: number }[];
};

function txComLinhas(linhas: LinhaMock[]) {
  const findMany = jest.fn().mockResolvedValue(linhas);
  return {
    tx: { folhaLinha: { findMany } } as never,
    findMany,
  };
}

describe('mesesDoVinculo', () => {
  const base = {
    escritorioId: 'esc',
    empresaClienteId: 'empresa',
    vinculoId: 'vinculo',
    admissao: '2025-01-02',
    desligamento: null,
    ano: 2026,
    estados: ['FECHADA' as never],
  };

  it('transforma linha em mes com dias e soma das variaveis, em ordem', async () => {
    const { tx, findMany } = txComLinhas([
      {
        competencia: { mes: 3 },
        verbas: [{ valor: 30_000 }, { valor: 20_000 }],
      },
      { competencia: { mes: 1 }, verbas: [] },
    ]);
    const meses = await mesesDoVinculo(tx, base);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        escritorioId: 'esc',
        empresaClienteId: 'empresa',
        vinculoId: 'vinculo',
        competencia: { ano: 2026, estado: { in: ['FECHADA'] } },
      },
      select: {
        competencia: { select: { mes: true } },
        verbas: {
          where: { codigo: { in: [...CODIGOS_VARIAVEIS_DECIMO] } },
          select: { valor: true },
        },
      },
    });
    expect(meses).toEqual([
      { mes: 1, diasDeVinculo: 31, variaveisCentavos: 0 },
      { mes: 3, diasDeVinculo: 31, variaveisCentavos: 50_000 },
    ]);
  });

  it('com ateMes, meses sem linha entram com variaveis nulas e os sem dia ficam fora', async () => {
    const { tx } = txComLinhas([
      { competencia: { mes: 1 }, verbas: [{ valor: 10_000 }] },
    ]);
    const meses = await mesesDoVinculo(tx, {
      ...base,
      admissao: '2026-02-05',
      desligamento: '2026-04-10',
      ateMes: 4,
    });
    expect(meses).toEqual([
      { mes: 2, diasDeVinculo: 24, variaveisCentavos: null },
      { mes: 3, diasDeVinculo: 31, variaveisCentavos: null },
      { mes: 4, diasDeVinculo: 10, variaveisCentavos: null },
    ]);
  });

  it('mes com linha mas zero dias de vínculo e descartado', async () => {
    const { tx } = txComLinhas([
      { competencia: { mes: 3 }, verbas: [{ valor: 10_000 }] },
    ]);
    const meses = await mesesDoVinculo(tx, {
      ...base,
      admissao: '2026-05-01',
    });
    expect(meses).toEqual([]);
  });
});
