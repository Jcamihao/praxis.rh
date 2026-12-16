import { ResumoFolhaService } from './resumo-folha.service';

const ESC = 'esc1';

type Linha = {
  id: string;
  nome: string;
  competenciasFolha: { estado: string }[];
};

function servicoCom(opcoes: {
  linhas: Linha[];
  naoUteis?: string[];
  onFindMany?: (args: Record<string, unknown>) => void;
  onDiaNaoUtil?: (args: Record<string, unknown>) => void;
}) {
  const tx = {
    empresaCliente: {
      findMany: jest.fn((args: Record<string, unknown>) => {
        opcoes.onFindMany?.(args);
        return Promise.resolve(opcoes.linhas);
      }),
    },
    diaNaoUtil: {
      findMany: jest.fn((args: Record<string, unknown>) => {
        opcoes.onDiaNaoUtil?.(args);
        return Promise.resolve(
          (opcoes.naoUteis ?? []).map((d) => ({
            dia: new Date(d + 'T00:00:00Z'),
          })),
        );
      }),
    },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return new ResumoFolhaService(tenant as never);
}

const TRES_EMPRESAS: Linha[] = [
  { id: 'emp-a', nome: 'Alfa', competenciasFolha: [] },
  { id: 'emp-b', nome: 'Beta', competenciasFolha: [{ estado: 'FECHADA' }] },
  { id: 'emp-c', nome: 'Gama', competenciasFolha: [{ estado: 'CALCULADA' }] },
];

describe('ResumoFolhaService.resumoPorEmpresa', () => {
  it('depois do prazo: sem competencia e calculada sao atrasadas; fechada nunca', async () => {
    const r = await servicoCom({ linhas: TRES_EMPRESAS }).resumoPorEmpresa(
      ESC,
      '2026-12-08',
    );
    expect(r.truncado).toBe(false);
    expect(r.empresas).toEqual([
      {
        empresaClienteId: 'emp-a',
        nome: 'Alfa',
        ano: 2026,
        mes: 11,
        estado: 'SEM_COMPETENCIA',
        prazo: '2026-12-07',
        atrasada: true,
      },
      {
        empresaClienteId: 'emp-b',
        nome: 'Beta',
        ano: 2026,
        mes: 11,
        estado: 'FECHADA',
        prazo: '2026-12-07',
        atrasada: false,
      },
      {
        empresaClienteId: 'emp-c',
        nome: 'Gama',
        ano: 2026,
        mes: 11,
        estado: 'CALCULADA',
        prazo: '2026-12-07',
        atrasada: true,
      },
    ]);
  });

  it('no dia do prazo ninguem e atrasado', async () => {
    const r = await servicoCom({ linhas: TRES_EMPRESAS }).resumoPorEmpresa(
      ESC,
      '2026-12-07',
    );
    expect(r.empresas.map((e) => e.atrasada)).toEqual([false, false, false]);
  });

  it('dia nao util do escritorio empurra o prazo', async () => {
    const r = await servicoCom({
      linhas: TRES_EMPRESAS,
      naoUteis: ['2026-12-03'],
    }).resumoPorEmpresa(ESC, '2026-12-07');
    expect(r.empresas[0].prazo).toBe('2026-12-08');
    expect(r.empresas[0].atrasada).toBe(false);
  });

  it('filtra empresas com vinculo ativo, escritorio e competencia do mes anterior', async () => {
    let args: Record<string, unknown> = {};
    await servicoCom({
      linhas: [],
      onFindMany: (a) => {
        args = a;
      },
    }).resumoPorEmpresa(ESC, '2026-12-08');
    expect(args).toMatchObject({
      where: {
        escritorioId: ESC,
        vinculos: { some: { dataDesligamento: null } },
      },
      orderBy: { nome: 'asc' },
      take: 51,
      select: {
        competenciasFolha: { where: { ano: 2026, mes: 11 } },
      },
    });
  });

  it('consulta dias nao uteis do mes inteiro (dia 1 ao 31)', async () => {
    let janela: Record<string, Date> = {};
    await servicoCom({
      linhas: [],
      onDiaNaoUtil: (a) => {
        janela = (a.where as { dia: Record<string, Date> }).dia;
      },
    }).resumoPorEmpresa(ESC, '2026-12-08');
    expect(janela.gte.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(janela.lte.toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('corta no limite e avisa que foi truncado', async () => {
    const r = await servicoCom({ linhas: TRES_EMPRESAS }).resumoPorEmpresa(
      ESC,
      '2026-12-08',
      2,
    );
    expect(r.truncado).toBe(true);
    expect(r.empresas.map((e) => e.empresaClienteId)).toEqual([
      'emp-a',
      'emp-b',
    ]);
  });
});
