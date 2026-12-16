import { FonteFolhaAtrasada } from './fonte-folha-atrasada';

type Empresa = {
  empresaClienteId: string;
  nome: string;
  ano: number;
  mes: number;
  estado: string;
  prazo: string;
  atrasada: boolean;
};

const AGORA = new Date('2026-12-08T15:00:00Z');

function fonteCom(opcoes: {
  folhaAtiva?: boolean;
  agora?: Date;
  empresas?: Empresa[];
  truncado?: boolean;
  onResumo?: (hoje: string, limite: number) => void;
}) {
  const tenant = {
    run: (_id: string, fn: (tx: unknown) => unknown) => Promise.resolve(fn({})),
  };
  const modulos = {
    estaAtivo: () => Promise.resolve(opcoes.folhaAtiva ?? true),
  };
  const resumo = {
    resumoPorEmpresa: jest.fn((_e: string, hoje: string, limite: number) => {
      opcoes.onResumo?.(hoje, limite);
      return Promise.resolve({
        empresas: opcoes.empresas ?? [],
        truncado: opcoes.truncado ?? false,
      });
    }),
  };
  return {
    fonte: new FonteFolhaAtrasada(
      tenant as never,
      modulos as never,
      resumo as never,
      () => opcoes.agora ?? AGORA,
    ),
    resumo,
  };
}

const ATRASADA: Empresa = {
  empresaClienteId: 'emp1',
  nome: 'Alfa Ltda',
  ano: 2026,
  mes: 11,
  estado: 'SEM_COMPETENCIA',
  prazo: '2026-12-07',
  atrasada: true,
};

describe('FonteFolhaAtrasada', () => {
  it('origem FOLHA_ATRASADA', () => {
    expect(fonteCom({}).fonte.origem).toBe('FOLHA_ATRASADA');
  });

  it('um candidato por empresa atrasada, com chave FOLHAATR, prazo e titulo sem dado de pessoa', async () => {
    const { fonte } = fonteCom({
      empresas: [
        ATRASADA,
        { ...ATRASADA, empresaClienteId: 'emp2', atrasada: false },
      ],
    });
    const coleta = await fonte.coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toEqual([
      {
        chave: 'FOLHAATR:emp1:2026-11',
        empresaClienteId: 'emp1',
        titulo: 'Folha 11/2026 atrasada - Alfa Ltda',
        venceEm: '2026-12-07',
      },
    ]);
  });

  it('fechar a competencia (empresa nao atrasada) tira o candidato da coleta', async () => {
    const { fonte } = fonteCom({
      empresas: [{ ...ATRASADA, estado: 'FECHADA', atrasada: false }],
    });
    expect((await fonte.coletar('esc1')).candidatos).toEqual([]);
  });

  it('com FOLHA desligada nao consulta o resumo', async () => {
    const { fonte, resumo } = fonteCom({ folhaAtiva: false });
    expect(await fonte.coletar('esc1')).toEqual({
      candidatos: [],
      completa: true,
    });
    expect(resumo.resumoPorEmpresa).not.toHaveBeenCalled();
  });

  it('resumo cortado deixa a coleta incompleta', async () => {
    const { fonte } = fonteCom({ empresas: [ATRASADA], truncado: true });
    expect((await fonte.coletar('esc1')).completa).toBe(false);
  });

  it('usa o dia de hoje do relogio (Sao Paulo) e o teto de 200 empresas', async () => {
    let chamada: [string, number] = ['', 0];
    const { fonte } = fonteCom({
      agora: new Date('2026-12-08T02:30:00Z'),
      onResumo: (hoje, limite) => {
        chamada = [hoje, limite];
      },
    });
    await fonte.coletar('esc1');
    expect(chamada).toEqual(['2026-12-07', 200]);
  });

  it('venceEm e chave vem do resumo, com o dia fixo na chamada', async () => {
    let hojeRecebido = '';
    const { fonte } = fonteCom({
      empresas: [ATRASADA],
      onResumo: (hoje) => {
        hojeRecebido = hoje;
      },
    });
    const coleta = await fonte.coletar('esc1');
    expect(hojeRecebido).toBe('2026-12-08');
    expect(coleta.candidatos[0]).toMatchObject({
      chave: 'FOLHAATR:emp1:2026-11',
      venceEm: '2026-12-07',
    });
  });
});
