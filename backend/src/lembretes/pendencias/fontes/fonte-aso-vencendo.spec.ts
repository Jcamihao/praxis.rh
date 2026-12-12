import { FonteAsoVencendo } from './fonte-aso-vencendo';

// A fonte so formata o que o AsoService derivou (a derivacao tem testes proprios). O que se
// prova aqui: chave, titulo com causa, janela, teto e o DP desligado nao consultar nada.
function fonteCom(
  opcoes: {
    vencendo?: Record<string, unknown>[];
    truncado?: boolean;
    dpAtivo?: boolean;
  } = {},
) {
  let consultou = false;
  const aso = {
    pendencias: () => {
      consultou = true;
      return Promise.resolve({
        vencendo: opcoes.vencendo ?? [],
        retorno: [],
        truncado: opcoes.truncado ?? false,
      });
    },
  };
  const tenant = {
    run: (_id: string, fn: (tx: unknown) => unknown) => Promise.resolve(fn({})),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  const fonte = new FonteAsoVencendo(
    tenant as never,
    modulos as never,
    aso as never,
  );
  return { fonte, consultouAso: () => consultou };
}

const SEED = {
  asoSemeadoraId: 'aso1',
  empresaClienteId: 'emp1',
  vinculoId: 'v1',
  venceEm: '2027-01-05',
  causa: null,
};

describe('FonteAsoVencendo', () => {
  it('mapeia a semeadora com chave, empresa e data formatada', async () => {
    const { fonte } = fonteCom({ vencendo: [SEED] });
    const coleta = await fonte.coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'ASOVENC:aso1:2027-01-05',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'ASO periodico vence em 05/01/2027',
        venceEm: '2027-01-05',
      },
    ]);
  });

  it('traz a causa da postergacao no titulo', async () => {
    const { fonte } = fonteCom({
      vencendo: [
        { ...SEED, causa: 'FERIAS' },
        { ...SEED, asoSemeadoraId: 'aso2', causa: 'AFASTAMENTO' },
      ],
    });
    const coleta = await fonte.coletar('esc1');
    const titulos = coleta.candidatos.map((c) => c.titulo);
    expect(titulos[0]).toBe(
      'ASO periodico vence em 05/01/2027 (adiado de ferias)',
    );
    expect(titulos[1]).toBe(
      'ASO periodico vence em 05/01/2027 (adiado de afastamento)',
    );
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
