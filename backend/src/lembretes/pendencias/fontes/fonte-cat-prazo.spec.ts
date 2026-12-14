import { FonteCatPrazo } from './fonte-cat-prazo';

// A fonte filtra CATs nao enviadas e calcula o prazo igual ao dto da task 8: proximo dia
// util, sem feriado nacional nem dia nao util do escritorio. O que se prova: filtro,
// mapeamento, feriados, teto e DP off.
function fonteCom(
  opcoes: {
    cats?: Record<string, unknown>[];
    dpAtivo?: boolean;
    diasNaoUteis?: string[];
    onArgs?: (args: Record<string, unknown>) => void;
  } = {},
) {
  const cats = opcoes.cats ?? [];
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          diaNaoUtil: {
            findMany: () =>
              Promise.resolve(
                (opcoes.diasNaoUteis ?? []).map((d) => ({
                  dia: new Date(`${d}T00:00:00Z`),
                })),
              ),
          },
          cat: {
            findMany: (args: Record<string, unknown>) => {
              opcoes.onArgs?.(args);
              return Promise.resolve(cats);
            },
          },
        }),
      ),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  return new FonteCatPrazo(tenant as never, modulos as never);
}

const CAT = {
  id: 'cat1',
  empresaClienteId: 'emp1',
  vinculoId: 'v1',
  // sexta-feira: o 1º dia util seguinte e a segunda.
  ocorridoEm: new Date('2026-12-11T00:00:00Z'),
};

describe('FonteCatPrazo', () => {
  it('busca so as nao enviadas com teto de 201', async () => {
    let args: Record<string, unknown> = {};
    await fonteCom({
      onArgs: (a) => {
        args = a;
      },
    }).coletar('esc1');
    expect(args).toMatchObject({
      where: { escritorioId: 'esc1', enviadoEm: null },
      take: 201,
    });
  });

  it('mapeia com prazo no proximo dia util', async () => {
    const coleta = await fonteCom({ cats: [CAT] }).coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'CATPRAZO:cat1',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'CAT a enviar ate 14/12/2026',
        venceEm: '2026-12-14',
      },
    ]);
  });

  it('pula feriado nacional: sexta antes do 7 de setembro vence na terca', async () => {
    const coleta = await fonteCom({
      cats: [{ ...CAT, ocorridoEm: new Date('2026-09-04T00:00:00Z') }],
    }).coletar('esc1');
    expect(coleta.candidatos[0]).toMatchObject({
      titulo: 'CAT a enviar ate 08/09/2026',
      venceEm: '2026-09-08',
    });
  });

  it('pula dia nao util cadastrado pelo escritorio', async () => {
    const coleta = await fonteCom({
      cats: [CAT],
      diasNaoUteis: ['2026-12-14'],
    }).coletar('esc1');
    expect(coleta.candidatos[0]).toMatchObject({ venceEm: '2026-12-15' });
  });

  it('teto estourado corta em 200 e devolve incomplete', async () => {
    const cats = Array.from({ length: 201 }, (_, i) => ({
      ...CAT,
      id: `cat${i}`,
    }));
    const coleta = await fonteCom({ cats }).coletar('esc1');
    expect(coleta.completa).toBe(false);
    expect(coleta.candidatos).toHaveLength(200);
  });

  it('com o DP desligado nao consulta nada', async () => {
    let consultou = false;
    const coleta = await fonteCom({
      dpAtivo: false,
      onArgs: () => {
        consultou = true;
      },
    }).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
    expect(consultou).toBe(false);
  });
});
