import { FonteAsoRetorno } from './fonte-aso-retorno';

function fonteCom(
  opcoes: {
    retorno?: Record<string, unknown>[];
    truncado?: boolean;
    dpAtivo?: boolean;
  } = {},
) {
  let consultou = false;
  const aso = {
    pendencias: () => {
      consultou = true;
      return Promise.resolve({
        vencendo: [],
        retorno: opcoes.retorno ?? [],
        truncado: opcoes.truncado ?? false,
      });
    },
  };
  const tenant = {
    run: (_id: string, fn: (tx: unknown) => unknown) => Promise.resolve(fn({})),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  const fonte = new FonteAsoRetorno(
    tenant as never,
    modulos as never,
    aso as never,
  );
  return { fonte, consultouAso: () => consultou };
}

describe('FonteAsoRetorno', () => {
  it('mapeia o afastamento encerrado com chave propria e prazo no titulo', async () => {
    const { fonte } = fonteCom({
      retorno: [
        {
          afastamentoId: 'afs1',
          empresaClienteId: 'emp1',
          vinculoId: 'v1',
          retornoEm: '2026-12-20',
        },
      ],
    });
    const coleta = await fonte.coletar('esc1');
    expect(coleta.candidatos).toEqual([
      {
        chave: 'ASORET:afs1',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'Retorno de afastamento: agende ASO de retorno ate 20/12/2026',
        venceEm: '2026-12-20',
      },
    ]);
  });

  it('com o DP desligado nao consulta nada', async () => {
    const { fonte, consultouAso } = fonteCom({ dpAtivo: false });
    const coleta = await fonte.coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
    expect(consultouAso()).toBe(false);
  });

  it('teto estourado devolve incomplete', async () => {
    const { fonte } = fonteCom({ truncado: true });
    const coleta = await fonte.coletar('esc1');
    expect(coleta.completa).toBe(false);
  });
});
