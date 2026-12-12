import { FonteAtestadoSoma } from './fonte-atestado-soma';

// A fonte so busca e agrupa; o calculo da soma mora na regra pura (testada no golden do DP).
// Aqui prova: gate do modulo, agrupamento por vinculo, ausencia que nao ocupa fora da coleta
// e o teto virando coleta incompleta.

type Linha = {
  vinculoId: string;
  inicio: Date;
  fim: Date;
};

function fonteCom(opcoes: {
  dpAtivo: boolean;
  ausencias?: Linha[];
  afastamentos?: { vinculoId: string; inicio: Date; fim: Date | null }[];
  vinculos?: { id: string; empresaClienteId: string }[];
}) {
  const tx = {
    ausencia: {
      findMany: () => Promise.resolve(opcoes.ausencias ?? []),
    },
    afastamento: {
      findMany: () => Promise.resolve(opcoes.afastamentos ?? []),
    },
    vinculo: {
      findMany: () => Promise.resolve(opcoes.vinculos ?? []),
    },
  };
  const tenant = {
    run: async (_id: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo) };
  return new FonteAtestadoSoma(tenant as never, modulos as never);
}

const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('FonteAtestadoSoma', () => {
  it('sem o modulo DP ligado: nada', async () => {
    const fonte = fonteCom({ dpAtivo: false });
    await expect(fonte.coletar('esc-1')).resolves.toEqual({
      candidatos: [],
      completa: true,
    });
  });

  it('vinculo com 16 dias em 60 sem afastamento vira candidato ancorado na janela', async () => {
    const fonte = fonteCom({
      dpAtivo: true,
      ausencias: [
        {
          vinculoId: 'vin-1',
          inicio: dia('2026-11-02'),
          fim: dia('2026-11-08'),
        },
        {
          vinculoId: 'vin-1',
          inicio: dia('2026-11-12'),
          fim: dia('2026-11-20'),
        },
      ],
      vinculos: [{ id: 'vin-1', empresaClienteId: 'emp-1' }],
    });
    const coleta = await fonte.coletar('esc-1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'ATSOMA:vin-1:2026-11-02',
        empresaClienteId: 'emp-1',
        vinculoId: 'vin-1',
        titulo: 'Atestados somam 16 dias: registre o afastamento',
        venceEm: '2026-11-17',
      },
    ]);
  });

  it('afastamento registrado no periodo silencia o vinculo', async () => {
    const fonte = fonteCom({
      dpAtivo: true,
      ausencias: [
        {
          vinculoId: 'vin-1',
          inicio: dia('2026-11-02'),
          fim: dia('2026-11-21'),
        },
      ],
      afastamentos: [
        {
          vinculoId: 'vin-1',
          inicio: dia('2026-11-03'),
          fim: dia('2026-11-25'),
        },
      ],
      vinculos: [{ id: 'vin-1', empresaClienteId: 'emp-1' }],
    });
    await expect(fonte.coletar('esc-1')).resolves.toEqual({
      candidatos: [],
      completa: true,
    });
  });

  it('dois vinculos independentes geram candidatos independentes', async () => {
    const ausencias: Linha[] = [
      { vinculoId: 'vin-1', inicio: dia('2026-11-02'), fim: dia('2026-11-08') },
      { vinculoId: 'vin-1', inicio: dia('2026-11-12'), fim: dia('2026-11-20') },
      { vinculoId: 'vin-2', inicio: dia('2026-11-02'), fim: dia('2026-11-21') },
    ];
    const fonte = fonteCom({
      dpAtivo: true,
      ausencias,
      vinculos: [
        { id: 'vin-1', empresaClienteId: 'emp-1' },
        { id: 'vin-2', empresaClienteId: 'emp-2' },
      ],
    });
    const coleta = await fonte.coletar('esc-1');
    expect(coleta.candidatos.map((c) => c.chave).sort()).toEqual([
      'ATSOMA:vin-1:2026-11-02',
      'ATSOMA:vin-2:2026-11-02',
    ]);
  });

  it('coleta acima do teto: incompleta (motor nao resolve o que nao viu)', async () => {
    const muitas: Linha[] = [];
    for (let i = 0; i < 201; i += 1) {
      muitas.push({
        vinculoId: `vin-${i}`,
        inicio: dia('2026-11-02'),
        fim: dia('2026-11-03'),
      });
    }
    const fonte = fonteCom({ dpAtivo: true, ausencias: muitas });
    const coleta = await fonte.coletar('esc-1');
    expect(coleta.completa).toBe(false);
  });
});
