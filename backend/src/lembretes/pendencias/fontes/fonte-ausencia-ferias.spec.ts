import { FonteAusenciaFerias } from './fonte-ausencia-ferias';

// Duas chamadas a ausencia.findMany (atestados/licencas e ferias) despachadas pelo filtro
// de tipo. O que se prova: sobreposicao gera, o que nao toca nao gera, chave/titulo/prazo.
function fonteCom(
  opcoes: {
    atestados?: Record<string, unknown>[];
    ferias?: Record<string, unknown>[];
    dpAtivo?: boolean;
  } = {},
) {
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          ausencia: {
            findMany: (args: { where: { tipo: unknown } }) =>
              Promise.resolve(
                String(args.where.tipo) === 'FERIAS'
                  ? (opcoes.ferias ?? [])
                  : (opcoes.atestados ?? []),
              ),
          },
          vinculo: {
            findMany: () =>
              Promise.resolve([{ id: 'v1', empresaClienteId: 'emp1' }]),
          },
        }),
      ),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  return new FonteAusenciaFerias(tenant as never, modulos as never);
}

const d = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

describe('FonteAusenciaFerias', () => {
  it('atestado sobre ferias gera com a ausencia na chave e o fim das ferias no prazo', async () => {
    const coleta = await fonteCom({
      atestados: [
        {
          id: 'a1',
          vinculoId: 'v1',
          inicio: d('2026-12-08'),
          fim: d('2026-12-12'),
        },
      ],
      ferias: [
        {
          id: 'f1',
          vinculoId: 'v1',
          inicio: d('2026-12-01'),
          fim: d('2026-12-15'),
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([
      {
        chave: 'AUSEMFER:a1',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'Atestado durante ferias: conferir com o contador',
        venceEm: '2026-12-15',
      },
    ]);
  });

  it('licenca sobre ferias usa o mesmo titulo', async () => {
    const coleta = await fonteCom({
      atestados: [
        {
          id: 'a2',
          vinculoId: 'v1',
          inicio: d('2026-12-08'),
          fim: d('2026-12-09'),
        },
      ],
      ferias: [
        {
          id: 'f1',
          vinculoId: 'v1',
          inicio: d('2026-12-05'),
          fim: d('2026-12-10'),
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos[0]?.titulo).toBe(
      'Atestado durante ferias: conferir com o contador',
    );
  });

  it('ausencia que nao toca as ferias (dia seguinte encosta, nao sobpoe) nao gera', async () => {
    const coleta = await fonteCom({
      atestados: [
        {
          id: 'a3',
          vinculoId: 'v1',
          inicio: d('2026-12-16'),
          fim: d('2026-12-18'),
        },
      ],
      ferias: [
        {
          id: 'f1',
          vinculoId: 'v1',
          inicio: d('2026-12-01'),
          fim: d('2026-12-15'),
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([]);
    expect(coleta.completa).toBe(true);
  });

  it('com o DP desligado nao consulta nada', async () => {
    const tenant = {
      run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
        Promise.resolve(
          fn({
            ausencia: {
              findMany: () => {
                throw new Error('nao deveria consultar');
              },
            },
          }),
        ),
    };
    const modulos = { estaAtivo: () => Promise.resolve(false) };
    const coleta = await new FonteAusenciaFerias(
      tenant as never,
      modulos as never,
    ).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
  });
});
