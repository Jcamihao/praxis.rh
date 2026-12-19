import { Logger } from '@nestjs/common';
import { InicioService, LIMITE_LISTAS_INICIO } from './inicio.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
// 01:00Z de 2/jun ainda e 22:00 de 1/jun em Sao Paulo.
const AGORA = new Date('2026-06-02T01:00:00Z');

const pedido = (n: number) => ({
  id: 'ped' + n,
  vinculoId: 'vp' + n,
  tipo: 'FERIAS',
  inicio: '2026-07-0' + (n % 9),
  fim: '2026-07-10',
  dias: 5,
  observacao: n === 1 ? 'consulta medica' : null,
});

function montar(opcoes: {
  ponto?: boolean;
  ferias?: boolean;
  pedidos?: unknown[];
  pendencias?: unknown[];
  itens?: unknown[];
  folha?: boolean;
  custo?: unknown;
  tabelaObrigacoes?: unknown[];
}) {
  const ponto = opcoes.ponto ?? true;
  const ferias = opcoes.ferias ?? true;
  const folha = opcoes.folha ?? false;
  const tx = {
    tabelaLegal: {
      findMany: jest.fn(() => Promise.resolve(opcoes.tabelaObrigacoes ?? [])),
    },
    diaNaoUtil: { findMany: jest.fn(() => Promise.resolve([])) },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const modulos = {
    estaAtivo: jest.fn((_tx: unknown, _e: string, m: string) =>
      Promise.resolve(m === 'PONTO' ? ponto : m === 'FERIAS' ? ferias : folha),
    ),
    // Modulos efetivos do usuario (desde a fatia 3b o Inicio le por aqui).
    ativosDoUsuario: jest.fn(() =>
      Promise.resolve([
        ...(ponto ? ['PONTO'] : []),
        ...(ferias ? ['FERIAS'] : []),
        ...(folha ? ['FOLHA'] : []),
      ]),
    ),
  };
  const painelHoje = {
    hoje: jest.fn(() =>
      Promise.resolve({
        entradas: 2,
        atrasos: 1,
        ausentes: 1,
        itens: opcoes.itens ?? [
          { vinculoId: 'v3', situacao: 'AUSENTE', entrada: null },
          { vinculoId: 'v2', situacao: 'ATRASADO', entrada: '09:30' },
          { vinculoId: 'v1', situacao: 'PRESENTE', entrada: '08:00' },
        ],
      }),
    ),
  };
  const pendencias = {
    pendencias: jest.fn(() =>
      Promise.resolve(
        opcoes.pendencias ?? [
          {
            vinculoId: 'v1',
            dia: '2026-05-29',
            lembrado: false,
            semRegistro: true,
          },
          {
            vinculoId: 'v2',
            dia: '2026-05-28',
            lembrado: true,
            semRegistro: false,
          },
          {
            vinculoId: 'v3',
            dia: '2026-05-27',
            lembrado: false,
            semRegistro: false,
          },
        ],
      ),
    ),
  };
  const resumoAusencias = {
    resumo: jest.fn(() => Promise.resolve({ pedidos: 7 })),
  };
  const pedidos = {
    listar: jest.fn((_e: string, _u: string, _c: unknown, limite: number) =>
      Promise.resolve({
        itens: (
          opcoes.pedidos ?? Array.from({ length: 3 }, (_, i) => pedido(i + 1))
        ).slice(0, limite),
      }),
    ),
  };
  const lembretes = {
    resumo: jest.fn(() =>
      Promise.resolve({ atrasados: 1, hoje: 2, proximos7Dias: 3 }),
    ),
  };
  const leitura = {
    nomesDeVinculos: jest.fn((_tx: unknown, _e: string, ids: string[]) =>
      Promise.resolve(
        new Map(
          ids.map((id) => [id, { pessoaId: 'p', nome: 'Ana Souza ' + id }]),
        ),
      ),
    ),
  };
  const indicadoresFolha = {
    custoDoEscritorio: jest.fn(() => Promise.resolve(opcoes.custo ?? null)),
  };
  const resumoFolha = {
    resumoPorEmpresa: jest.fn(() =>
      Promise.resolve({
        empresas: [
          {
            empresaClienteId: 'emp1',
            nome: 'Alfa',
            ano: 2026,
            mes: 5,
            estado: 'SEM_COMPETENCIA',
            prazo: '2026-06-05',
            atrasada: true,
          },
        ],
        truncado: false,
      }),
    ),
  };
  const servico = new InicioService(
    tenant as never,
    modulos as never,
    painelHoje as never,
    pendencias as never,
    resumoAusencias as never,
    pedidos as never,
    lembretes as never,
    leitura as never,
    indicadoresFolha as never,
    resumoFolha as never,
    () => AGORA,
  );
  return {
    servico,
    indicadoresFolha,
    resumoFolha,
    painelHoje,
    pendencias,
    resumoAusencias,
    pedidos,
    lembretes,
    leitura,
    tx,
  };
}

describe('InicioService', () => {
  const CUSTO = {
    competencia: { ano: 2026, mes: 5 },
    heCentavos: 1500,
    absenteismoBps: 100,
    rotatividade12mBps: 1333,
  };

  it('ADMIN com FOLHA ligada recebe o custo do escritorio', async () => {
    const { servico, indicadoresFolha } = montar({ folha: true, custo: CUSTO });
    const r = await servico.inicio(ESC, USR, 'ADMIN');
    expect(r.custo).toEqual(CUSTO);
    expect(indicadoresFolha.custoDoEscritorio).toHaveBeenCalledTimes(1);
  });

  it('ANALISTA: custo null e nenhuma consulta de custo', async () => {
    const { servico, indicadoresFolha } = montar({ folha: true, custo: CUSTO });
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(r.custo).toBeNull();
    expect(indicadoresFolha.custoDoEscritorio).not.toHaveBeenCalled();
  });

  it('falha no calculo do custo: custo null e o Inicio continua', async () => {
    const erro = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      const { servico, indicadoresFolha } = montar({ folha: true });
      indicadoresFolha.custoDoEscritorio.mockRejectedValueOnce(
        new Error('snapshot quebrado'),
      );
      const r = await servico.inicio(ESC, USR, 'ADMIN');
      expect(r.custo).toBeNull();
      expect(r.pendenciasPonto).toHaveLength(2);
      expect(erro).toHaveBeenCalledTimes(1);
    } finally {
      erro.mockRestore();
    }
  });

  it('sem FOLHA ligada: custo null e nenhuma consulta, mesmo para ADMIN', async () => {
    const { servico, indicadoresFolha } = montar({
      folha: false,
      custo: CUSTO,
    });
    const r = await servico.inicio(ESC, USR, 'ADMIN');
    expect(r.custo).toBeNull();
    expect(indicadoresFolha.custoDoEscritorio).not.toHaveBeenCalled();
  });

  it('FOLHA desligada: obrigacoes nulas, sem ler a tabela', async () => {
    const { servico, tx } = montar({});
    expect((await servico.inicio(ESC, USR, 'ADMIN')).obrigacoes).toBeNull();
    expect(tx.tabelaLegal.findMany).not.toHaveBeenCalled();
  });

  it('FOLHA ligada: lista o vencimento do mes (dia util anterior)', async () => {
    const { servico } = montar({
      folha: true,
      tabelaObrigacoes: [
        {
          parametros: {
            obrigacoes: [
              {
                codigo: 'FGTS',
                rotulo: 'Recolhimento do FGTS',
                regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 },
              },
            ],
          },
        },
      ],
    });
    expect((await servico.inicio(ESC, USR, 'ADMIN')).obrigacoes).toEqual([
      { codigo: 'FGTS', rotulo: 'Recolhimento do FGTS', venceEm: '2026-06-19' },
    ]);
  });

  it('usa o dia de Sao Paulo, nao o de UTC', async () => {
    const { servico } = montar({});
    expect((await servico.inicio(ESC, USR, 'ANALISTA')).data).toBe(
      '2026-06-01',
    );
  });

  it('formato: contadores do Ponto, pedidos de Ferias e lembretes', async () => {
    const { servico } = montar({});
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(r.naEmpresa).toEqual({ presentes: 2, total: 3 });
    expect(r.atrasos).toBe(1);
    expect(r.ausentes).toBe(1);
    expect(r.pedidos).toBe(7);
    expect(r.lembretes).toEqual({ atrasados: 1, hoje: 2, proximos7Dias: 3 });
  });

  it('chegadas: so quem tem entrada, ordenadas por horario, com iniciais e flag de atraso', async () => {
    const { servico } = montar({});
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(r.chegadas).toEqual([
      {
        vinculoId: 'v1',
        nome: 'Ana Souza v1',
        iniciais: 'AV',
        entrada: '08:00',
        atrasado: false,
      },
      {
        vinculoId: 'v2',
        nome: 'Ana Souza v2',
        iniciais: 'AV',
        entrada: '09:30',
        atrasado: true,
      },
    ]);
  });

  it('pedidos: pede so 10 ao service (decifra so o que exibe), com o escritorio e o usuario', async () => {
    const { servico, pedidos } = montar({
      pedidos: Array.from({ length: 12 }, (_, i) => pedido(i + 1)),
    });
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(pedidos.listar).toHaveBeenCalledWith(
      ESC,
      USR,
      { situacao: 'PEDIDA' },
      LIMITE_LISTAS_INICIO,
    );
    expect(r.pedidosPendentes).toHaveLength(10);
    expect(r.pedidosPendentes[0]).toMatchObject({
      id: 'ped1',
      nome: 'Ana Souza vp1',
      motivo: 'consulta medica',
    });
  });

  it('pendencias: sem as ja lembradas, com descricao fixa', async () => {
    const { servico } = montar({});
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(r.pendenciasPonto).toEqual([
      {
        vinculoId: 'v1',
        nome: 'Ana Souza v1',
        dia: '2026-05-29',
        descricao: 'Sem registro',
      },
      {
        vinculoId: 'v3',
        nome: 'Ana Souza v3',
        dia: '2026-05-27',
        descricao: 'Entrada sem saída',
      },
    ]);
  });

  it('pendencias: corta em 10', async () => {
    const muitas = Array.from({ length: 15 }, (_, i) => ({
      vinculoId: 'v' + i,
      dia: '2026-05-29',
      lembrado: false,
      semRegistro: true,
    }));
    const { servico } = montar({ pendencias: muitas });
    expect(
      (await servico.inicio(ESC, USR, 'ANALISTA')).pendenciasPonto,
    ).toHaveLength(10);
  });

  it('nomes em uma leitura so e so dos que entram na resposta (depois do corte)', async () => {
    const { servico, leitura } = montar({
      pedidos: Array.from({ length: 12 }, (_, i) => pedido(i + 1)),
    });
    await servico.inicio(ESC, USR, 'ANALISTA');
    expect(leitura.nomesDeVinculos).toHaveBeenCalledTimes(1);
    const ids = (
      leitura.nomesDeVinculos.mock.calls[0] as unknown[]
    )[2] as string[];
    expect(ids).not.toContain('vp11');
    expect(ids).not.toContain('vp12');
    expect(ids).toContain('vp10');
  });

  it('PONTO desligado: nao chama o Ponto; campos nulos ou vazios', async () => {
    const { servico, painelHoje, pendencias } = montar({ ponto: false });
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(painelHoje.hoje).not.toHaveBeenCalled();
    expect(pendencias.pendencias).not.toHaveBeenCalled();
    expect(r).toMatchObject({
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      chegadas: [],
      pendenciasPonto: [],
    });
    expect(r.pedidosPendentes.length).toBeGreaterThan(0);
  });

  it('FERIAS desligado: nao chama Ferias (nem decifra motivo); pedidos nulo e lista vazia', async () => {
    const { servico, pedidos, resumoAusencias, lembretes } = montar({
      ferias: false,
    });
    const r = await servico.inicio(ESC, USR, 'ANALISTA');
    expect(pedidos.listar).not.toHaveBeenCalled();
    expect(resumoAusencias.resumo).not.toHaveBeenCalled();
    expect(r.pedidos).toBeNull();
    expect(r.pedidosPendentes).toEqual([]);
    expect(lembretes.resumo).toHaveBeenCalledWith(ESC);
    expect(r.chegadas.length).toBeGreaterThan(0);
  });

  it('FOLHA desligada: folha nulo e a competencia nao e consultada', async () => {
    const { servico, resumoFolha } = montar({});
    const r = await servico.inicio(ESC, USR, 'ADMIN');
    expect(r.folha).toBeNull();
    expect(resumoFolha.resumoPorEmpresa).not.toHaveBeenCalled();
  });

  it('FOLHA ligada: resumo por empresa do dia de Sao Paulo', async () => {
    const { servico, resumoFolha } = montar({ folha: true });
    const r = await servico.inicio(ESC, USR, 'ADMIN');
    expect(resumoFolha.resumoPorEmpresa).toHaveBeenCalledWith(
      ESC,
      '2026-06-01',
    );
    expect(r.folha).toEqual({
      empresas: [expect.objectContaining({ nome: 'Alfa', atrasada: true })],
      truncado: false,
    });
  });

  it('nome e motivo fora de console', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const { servico } = montar({});
      await servico.inicio(ESC, USR, 'ANALISTA');
      for (const e of espioes) expect(e).not.toHaveBeenCalled();
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });
});
