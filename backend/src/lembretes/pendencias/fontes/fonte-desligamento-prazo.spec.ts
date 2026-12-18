import { FonteDesligamentoPrazo } from './fonte-desligamento-prazo';

// Relogio fixo: hoje (SP) = 2026-12-18. Prazo = fato + 10 dias; alerta = 7 dias.
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-18T12:00:00Z'));
});

afterEach(() => {
  jest.useRealTimers();
});

type Vinculo = Record<string, unknown>;

function fonteCom(
  opcoes: {
    vinculos?: Vinculo[];
    dpAtivo?: boolean;
    onWhere?: (where: Record<string, unknown>) => void;
    onRaw?: (valores: unknown[]) => void;
  } = {},
) {
  const vinculos = opcoes.vinculos ?? [];
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          $queryRaw: (_sql: unknown, ...valores: unknown[]) => {
            opcoes.onRaw?.(valores);
            return Promise.resolve(vinculos.map((v) => ({ id: v.id })));
          },
          vinculo: {
            findMany: (args: { where: Record<string, unknown> }) => {
              opcoes.onWhere?.(args.where);
              return Promise.resolve(vinculos);
            },
          },
        }),
      ),
  };
  const modulos = { estaAtivo: () => Promise.resolve(opcoes.dpAtivo ?? true) };
  return new FonteDesligamentoPrazo(tenant as never, modulos as never);
}

const pessoa = { nome: 'Ana Lima' };
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

// Fato 2026-12-13 -> prazo 2026-12-23 (hoje + 5): dentro do alerta.
const VINCULO = {
  id: 'v1',
  empresaClienteId: 'emp1',
  dataDesligamento: dia('2026-12-13'),
  pessoa,
  desligamentoProcesso: null,
};

describe('FonteDesligamentoPrazo', () => {
  it('sem processo, com prazo a 5 dias: candidato com chave, empresa, vinculo e prazo', async () => {
    const coleta = await fonteCom({ vinculos: [VINCULO] }).coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'DESLIG:v1:2026-12-23',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'Pagamento da rescisao de Ana Lima vence em 23/12/2026',
        venceEm: '2026-12-23',
      },
    ]);
  });

  it('desligamento sem processo gera pendencia: a fonte ancora no vinculo, nao no processo', async () => {
    const coleta = await fonteCom({ vinculos: [VINCULO] }).coletar('esc1');
    expect(coleta.candidatos).toHaveLength(1);
    expect(coleta.candidatos[0].chave).toMatch(/^DESLIG:v1:/);
  });

  it('processo com pagamento registrado nao gera pendencia', async () => {
    const coleta = await fonteCom({
      vinculos: [
        {
          ...VINCULO,
          desligamentoProcesso: {
            dataFato: dia('2026-12-13'),
            pagoEm: dia('2026-12-15'),
            estado: 'ABERTO',
          },
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([]);
  });

  it('processo CONCLUIDO sem pagoEm (invariante violada) nao gera pendencia', async () => {
    const coleta = await fonteCom({
      vinculos: [
        {
          ...VINCULO,
          desligamentoProcesso: {
            dataFato: dia('2026-12-13'),
            pagoEm: null,
            estado: 'CONCLUIDO',
          },
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([]);
  });

  it('processo ABERTO sem pagoEm continua gerando pendencia', async () => {
    const coleta = await fonteCom({
      vinculos: [
        {
          ...VINCULO,
          desligamentoProcesso: {
            dataFato: dia('2026-12-13'),
            pagoEm: null,
            estado: 'ABERTO',
          },
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toHaveLength(1);
  });

  it('prazo vencido usa o verbo venceu', async () => {
    const coleta = await fonteCom({
      vinculos: [{ ...VINCULO, dataDesligamento: dia('2026-12-01') }],
    }).coletar('esc1');
    expect(coleta.candidatos[0].titulo).toBe(
      'Pagamento da rescisao de Ana Lima venceu 11/12/2026',
    );
    expect(coleta.candidatos[0].venceEm).toBe('2026-12-11');
  });

  it('prazo a mais de 7 dias nao gera pendencia ainda', async () => {
    const coleta = await fonteCom({
      vinculos: [{ ...VINCULO, dataDesligamento: dia('2026-12-30') }],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([]);
  });

  it('filtra no banco: escritorio, janela de 30 dias ate o corte do alerta e teto de 201 linhas', async () => {
    let valores: unknown[] = [];
    await fonteCom({
      onRaw: (v) => {
        valores = v;
      },
    }).coletar('esc1');
    expect(valores).toEqual(['esc1', '2026-11-18', '2026-12-15', 201]);
  });

  it('processo pago mas ancorado em outra data (fato remarcado) volta a gerar pendencia', async () => {
    const coleta = await fonteCom({
      vinculos: [
        {
          ...VINCULO,
          desligamentoProcesso: {
            dataFato: dia('2026-12-02'),
            pagoEm: dia('2026-12-05'),
            estado: 'CONCLUIDO',
          },
        },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos).toHaveLength(1);
    expect(coleta.candidatos[0].chave).toBe('DESLIG:v1:2026-12-23');
  });

  it('vinculo reaberto (sem data de desligamento) nao gera pendencia nenhuma', async () => {
    const coleta = await fonteCom({
      vinculos: [{ ...VINCULO, dataDesligamento: null }],
    }).coletar('esc1');
    expect(coleta.candidatos).toEqual([]);
  });

  it('com o DP desligado nao consulta nada', async () => {
    let consultou = false;
    const coleta = await fonteCom({
      dpAtivo: false,
      onRaw: () => {
        consultou = true;
      },
    }).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
    expect(consultou).toBe(false);
  });

  it('vinculos alem do limite tornam a coleta incompleta', async () => {
    const duzentosUm = Array.from({ length: 201 }, (_, i) => ({
      ...VINCULO,
      id: `v${i}`,
    }));
    const coleta = await fonteCom({ vinculos: duzentosUm }).coletar('esc1');
    expect(coleta.completa).toBe(false);
    expect(coleta.candidatos).toHaveLength(200);
  });
});
