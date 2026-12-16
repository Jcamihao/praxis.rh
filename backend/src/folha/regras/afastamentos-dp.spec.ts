import {
  afastamentoCobreOrigem,
  ausenciaDoAfastamento,
} from './afastamentos-dp';

const periodo = { de: '2026-03-01', ate: '2026-03-31' };

describe('afastamentoCobreOrigem', () => {
  const origem = { inicio: '2026-03-01', fim: '2026-03-20' };

  it('cobre quando o afastamento tem a mesma janela da origem', () => {
    expect(
      afastamentoCobreOrigem(origem, {
        inicio: '2026-03-01',
        fim: '2026-03-20',
      }),
    ).toBe(true);
  });

  it('nao cobre quando o afastamento termina antes da origem', () => {
    expect(
      afastamentoCobreOrigem(origem, {
        inicio: '2026-03-01',
        fim: '2026-03-19',
      }),
    ).toBe(false);
  });

  it('nao cobre quando o afastamento comeca depois da origem', () => {
    expect(
      afastamentoCobreOrigem(origem, {
        inicio: '2026-03-02',
        fim: '2026-03-20',
      }),
    ).toBe(false);
  });

  it('afastamento em aberto cobre o fim da origem', () => {
    expect(
      afastamentoCobreOrigem(origem, { inicio: '2026-03-01', fim: null }),
    ).toBe(true);
  });
});

describe('ausenciaDoAfastamento', () => {
  it('vira LICENCA com o id do afastamento e o fim informado', () => {
    expect(
      ausenciaDoAfastamento(
        { id: 'afastamento', inicio: '2026-03-01', fim: '2026-03-20' },
        periodo,
      ),
    ).toEqual({
      id: 'afastamento',
      tipo: 'LICENCA',
      inicio: '2026-03-01',
      fim: '2026-03-20',
      abonoDias: null,
    });
  });

  it('afastamento em aberto vale ate o fim da competencia', () => {
    expect(
      ausenciaDoAfastamento(
        { id: 'aberto', inicio: '2026-03-10', fim: null },
        periodo,
      ).fim,
    ).toBe('2026-03-31');
  });
});
