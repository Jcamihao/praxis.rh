import { diasNaoUteisDoEscritorio } from './dias-nao-uteis';

function txCom(dias: string[], onArgs?: (a: Record<string, unknown>) => void) {
  return {
    diaNaoUtil: {
      findMany: (args: Record<string, unknown>) => {
        onArgs?.(args);
        return Promise.resolve(
          dias.map((d) => ({ dia: new Date(`${d}T00:00:00Z`) })),
        );
      },
    },
  } as never;
}

describe('diasNaoUteisDoEscritorio', () => {
  it('sem ocorrencias nao consulta o banco', async () => {
    let consultou = false;
    const r = await diasNaoUteisDoEscritorio(
      txCom([], () => {
        consultou = true;
      }),
      'esc1',
      [],
    );
    expect(r).toEqual([]);
    expect(consultou).toBe(false);
  });

  it('filtra pelo escritorio e pela faixa: menor ocorrencia ate a maior + 30 dias', async () => {
    let args: { where?: { escritorioId?: string; dia?: unknown } } = {};
    await diasNaoUteisDoEscritorio(
      txCom([], (a) => {
        args = a;
      }),
      'esc1',
      ['2026-12-20', '2026-12-01', '2026-12-10'],
    );
    expect(args.where?.escritorioId).toBe('esc1');
    expect(args.where?.dia).toEqual({
      gte: new Date('2026-12-01T00:00:00Z'),
      lte: new Date('2027-01-19T00:00:00Z'),
    });
  });

  it('devolve os dias como AAAA-MM-DD', async () => {
    const r = await diasNaoUteisDoEscritorio(txCom(['2026-12-29']), 'esc1', [
      '2026-12-28',
    ]);
    expect(r).toEqual(['2026-12-29']);
  });
});
