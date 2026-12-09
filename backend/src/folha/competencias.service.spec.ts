import type { Prisma } from '@prisma/client';
import type { ModulosService } from '../modulos/modulos.service';
import type { CriptografiaService } from '../criptografia/criptografia.service';
import type { Leitura, PontoLeitura } from '../ponto/ponto-leitura';
import type { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CompetenciasController } from './competencias.controller';
import { CompetenciasService } from './competencias.service';
import { consolidarPonto } from './regras/consolidacao-ponto';
import { aplicarCorrecao, snapshotZerado } from './regras/entrada';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };
const data = new Date('2026-03-31T08:00:00Z');
const dataPersistida = new Date('2026-03-31T08:00:01Z');
const vinculos = ['a', 'b', 'c'].map((id) => ({
  id,
  empresaClienteId: 'empresa',
  dataAdmissao: '2026-03-01',
  dataDesligamento: null,
}));
const batidas = {
  id: 'marcacao',
  vinculoId: 'a',
  dia: '2026-03-02',
  entrada: 540,
  saidaIntervalo: 720,
  retornoIntervalo: 780,
  saida: 1200,
  origem: 'MANUAL',
  observacao: null,
  atualizadoEm: data,
};

function ambiente(estado = 'ABERTA') {
  const leitura: Leitura = {
    vinculos,
    diasNaoUteis: new Set(['2026-03-03']),
    jornadas: new Map(),
    marcacoes: new Map([
      ['a', new Map([[batidas.dia, batidas]])],
      ['b', new Map([[batidas.dia, { ...batidas, vinculoId: 'b' }]])],
    ]),
    ajustes: new Map([['a', -5]]),
    ausencias: new Map(),
  };
  const ponto = {
    carregar: jest.fn().mockResolvedValue(leitura),
    carregarVinculos: jest.fn().mockResolvedValue(vinculos),
    carregarAusencias: jest.fn().mockResolvedValue(new Map()),
    carregarEscalas: jest.fn().mockResolvedValue({
      jornadas: new Map(),
      diasNaoUteis: new Set(),
    }),
  };
  const criptografia = {
    decifrar: jest.fn((_escritorio: string, valor: string) => valor),
  };
  const auditoria = { registrar: jest.fn() };
  const modulos = { estaAtivo: jest.fn().mockResolvedValue(true) };
  const tx = {
    $queryRaw: jest
      .fn<Promise<object[]>, [TemplateStringsArray, ...string[]]>()
      .mockResolvedValue([
        {
          id: 'competencia',
          empresaClienteId: 'empresa',
          ano: 2026,
          mes: 3,
          estado,
        },
      ]),
    mestreFolha: {
      findMany: jest.fn().mockResolvedValue([
        {
          vinculoId: 'b',
          limiteHeMensalMinutos: 60,
          noturnoDas: '19:00',
          noturnoAte: '05:00',
        },
      ]),
    },
    ausencia: { findMany: jest.fn().mockResolvedValue([]) },
    competenciaFolha: {
      update: jest.fn().mockResolvedValue({
        estado: 'CONSOLIDADA',
        consolidadaEm: dataPersistida,
      }),
    },
    consolidacaoVinculo: {
      deleteMany: jest.fn(),
      createManyAndReturn: jest.fn(({ data }: { data: object[] }) =>
        Promise.resolve(data.map((item) => ({ ...item, id: 'consolidacao' }))),
      ),
      findUnique: jest.fn().mockResolvedValue({
        id: 'consolidacao',
        competenciaId: 'competencia',
        vinculoId: 'a',
        dados: snapshotZerado('a'),
      }),
      update: jest.fn().mockResolvedValue({ id: 'consolidacao' }),
    },
  };
  const service = new CompetenciasService(
    auditoria,
    ponto as unknown as PontoLeitura,
    modulos as unknown as ModulosService,
    criptografia as unknown as CriptografiaService,
    () => data,
  );
  return {
    service,
    tx,
    prisma: tx as unknown as Prisma.TransactionClient,
    ponto,
    auditoria,
    modulos,
    leitura,
  };
}

it('lê em lote e consolida 3 vínculos usando o limite mensal e a janela noturna de cada mestre', async () => {
  const { service, tx, prisma, ponto, auditoria } = ambiente();
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.consolidadaEm).toBe(dataPersistida);
  expect(ponto.carregar).toHaveBeenCalledTimes(1);
  expect(tx.mestreFolha.findMany).toHaveBeenCalledTimes(1);
  expect(tx.consolidacaoVinculo.createManyAndReturn).toHaveBeenCalledTimes(1);
  expect(recibo.consolidacoes.map((linha) => linha.dados)).toEqual([
    expect.objectContaining({
      vinculoId: 'a',
      horasTrabalhadasMinutos: 600,
      minutosHe50: 120,
      minutosHe100: 0,
      bancoHorasMinutos: 115,
      diasUteisMes: 21,
      diasUteisTrabalhados: 1,
      pendencias: [],
    }),
    expect.objectContaining({
      vinculoId: 'b',
      minutosHe50: 60,
      minutosHe100: 60,
      minutosNoturnos: 60,
    }),
    snapshotZerado('c'),
  ]);
  expect(recibo.consolidacoes[0].dados).not.toHaveProperty('dsrMinutos');
  expect(auditoria.registrar).toHaveBeenCalledWith(
    prisma,
    ator,
    'REGISTROU',
    'CompetenciaFolha',
    'competencia',
  );
});

it('reconsolida sob lock e substitui a fotografia antes da gravação em lote', async () => {
  const { service, tx, prisma } = ambiente('CONSOLIDADA');
  await service.consolidar(prisma, ator, 'competencia');
  expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain('FOR NO KEY UPDATE');
  expect(tx.consolidacaoVinculo.deleteMany).toHaveBeenCalledWith({
    where: { escritorioId: ator.escritorioId, competenciaId: 'competencia' },
  });
  expect(
    tx.consolidacaoVinculo.deleteMany.mock.invocationCallOrder[0],
  ).toBeLessThan(
    tx.consolidacaoVinculo.createManyAndReturn.mock.invocationCallOrder[0],
  );
});

it('recusa corrigir em CALCULADA e preserva a auditoria', async () => {
  const { service, tx, prisma, auditoria } = ambiente('CALCULADA');
  await expect(
    service.corrigirLancamento(prisma, ator, 'consolidacao', {
      minutosHe50: 10,
    }),
  ).rejects.toThrow('transicao invalida');
  expect(tx.consolidacaoVinculo.update).not.toHaveBeenCalled();
  expect(auditoria.registrar).not.toHaveBeenCalled();
});

it('mantém férias e espécie de afastamento pendentes sem inventar dados', async () => {
  const { service, prisma, leitura } = ambiente();
  leitura.ausencias.set('a', [
    { tipo: 'FERIAS', inicio: '2026-03-04', fim: '2026-03-05' },
    { tipo: 'LICENCA', inicio: '2026-03-06', fim: '2026-03-07' },
  ]);
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.consolidacoes[0].dados).toHaveProperty('pendencias', [
    'afastamentos',
    'ferias',
  ]);
  expect(recibo.consolidacoes[0].dados).not.toHaveProperty('ferias');
  expect(recibo.consolidacoes[0].dados).not.toHaveProperty('afastamentos');
});

it('produz fotografias zeradas e avisa quando Ponto está desligado', async () => {
  const { service, prisma, modulos, ponto } = ambiente();
  modulos.estaAtivo.mockResolvedValue(false);
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(ponto.carregar).not.toHaveBeenCalled();
  expect(recibo.consolidacoes.map((linha) => linha.dados)).toEqual(
    vinculos.map(({ id }) => snapshotZerado(id)),
  );
  expect(recibo.avisos).toEqual(['modulo ponto desligado']);
});

it('consolida o último mês do maior ano aceito pela API', async () => {
  const { service, tx, prisma } = ambiente();
  tx.$queryRaw.mockResolvedValue([
    {
      id: 'competencia',
      empresaClienteId: 'empresa',
      ano: 9999,
      mes: 12,
      estado: 'ABERTA',
    },
  ]);
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.consolidacoes).toHaveLength(3);
});

it('preserva ajuste do mês sem jornada nem marcação e dá precedência ao afastamento', async () => {
  const { service, prisma, leitura } = ambiente();
  leitura.ajustes.set('c', 75);
  leitura.ausencias.set('c', [
    { tipo: 'FERIAS', inicio: '2026-03-01', fim: '2026-03-02' },
    { tipo: 'LICENCA', inicio: '2026-02-28', fim: '2026-03-02' },
  ]);

  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.avisos).toContain('vinculos sem jornada e sem marcacoes');
  expect(recibo.consolidacoes[2].dados).toMatchObject({
    bancoHorasMinutos: 75,
    horasTrabalhadasMinutos: 0,
    pendencias: ['afastamentos', 'ferias'],
  });
  expect(recibo.consolidacoes[2].dados).not.toHaveProperty('ferias');
});

it('valida dias e afastamentos pelo mês da competência', () => {
  const snapshot = snapshotZerado('a');
  const fevereiro = { de: '2026-02-01', ate: '2026-02-28' };
  const afastamentos = [
    { categoria: 'EMPRESA_15_DIAS', inicio: '2026-01-31', fim: '2026-02-02' },
  ];

  expect(aplicarCorrecao(snapshot, { diasUteisMes: 29 }, fevereiro)).toBeNull();
  expect(aplicarCorrecao(snapshot, { afastamentos }, fevereiro)).toMatchObject({
    afastamentos,
  });
  expect(
    aplicarCorrecao(
      snapshot,
      { afastamentos },
      { de: '2026-03-01', ate: '2026-03-31' },
    ),
  ).toBeNull();
});

it('conta a janela noturna dos dois lados da meia-noite, descontando os intervalos', () => {
  const antesDaMeiaNoite = {
    dia: '2026-03-02',
    entrada: 21 * 60,
    saidaIntervalo: 22 * 60 + 10,
    retornoIntervalo: 22 * 60 + 40,
    saida: 23 * 60 + 30,
  };
  const aposMeiaNoite = {
    dia: '2026-03-03',
    entrada: 30,
    saidaIntervalo: 4 * 60 + 45,
    retornoIntervalo: 5 * 60 + 15,
    saida: 6 * 60,
  };
  const dados = consolidarPonto(
    {
      vinculo: vinculos[0],
      jornada: {
        entradaPrevistaMin: 540,
        jornadaDiariaMin: 480,
        diasUteis: 62,
      },
      ctx: { diasNaoUteis: new Set(), ausencias: [] },
      marcacoes: new Map([
        [antesDaMeiaNoite.dia, antesDaMeiaNoite],
        [aposMeiaNoite.dia, aposMeiaNoite],
      ]),
      ajustesMin: 0,
    },
    { de: '2026-03-01', ate: '2026-03-31' },
  );

  expect(dados.horasTrabalhadasMinutos).toBe(420);
  expect(dados.minutosNoturnos).toBe(315);
});

it.each([
  [false, 'gravacao nao realizada'],
  [true, 'resultado da gravacao desconhecido. confira na tela'],
])(
  'distingue falha do banco com a operação concluída = %s',
  async (concluida, mensagem) => {
    const { service, prisma } = ambiente();
    const run = jest.fn(
      async (
        _id: string,
        executar: (tx: Prisma.TransactionClient) => Promise<unknown>,
      ) => {
        if (concluida) await executar(prisma);
        throw new Error('falha de conexao simulada');
      },
    );
    const controller = new CompetenciasController(
      { run } as unknown as TenantPrismaService,
      service,
    );

    await expect(
      controller.consolidar(
        { ...ator, papel: 'ANALISTA', sessaoId: 'sessao' },
        'competencia',
      ),
    ).rejects.toThrow(mensagem);
    expect(run).toHaveBeenCalledTimes(1);
  },
);

describe('faltas do periodo aquisitivo (janela k-1) e ferias de aquisitivos diferentes', () => {
  const admitido = {
    id: 'a',
    empresaClienteId: 'empresa',
    dataAdmissao: '2024-03-15',
    dataDesligamento: null,
  };
  const feriasEm = (inicio: string, fim: string) => ({
    tipo: 'FERIAS',
    inicio,
    fim,
    abonoDias: 0,
  });
  const faltaEm = (inicio: string, fim: string) => ({
    tipo: 'FALTA',
    inicio,
    fim,
  });

  it('ferias em 2026-03-05 (aquisitivo k=1) contam as faltas do aquisitivo k-1: 2024-03-15 a 2025-03-14', async () => {
    const { service, prisma, modulos, ponto } = ambiente();
    modulos.estaAtivo.mockResolvedValue(false);
    ponto.carregarVinculos.mockResolvedValue([admitido]);
    ponto.carregarAusencias.mockImplementation(
      (_tx, _esc, _ids, periodo: { de: string }) =>
        Promise.resolve(
          periodo.de === '2024-03-15'
            ? new Map([['a', [faltaEm('2024-04-17', '2024-04-17')]]])
            : new Map([['a', [feriasEm('2026-03-05', '2026-03-06')]]]),
        ),
    );
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    expect(ponto.carregarAusencias).toHaveBeenCalledWith(
      expect.anything(),
      ator.escritorioId,
      ['a'],
      { de: '2024-03-15', ate: '2025-03-14' },
    );
    expect(recibo.consolidacoes[0].dados).toMatchObject({
      ferias: { ausenciasPeriodoAquisitivo: 1 },
    });
  });

  it('ferias de aquisitivos diferentes no mesmo mes: sem base, pendencia de ferias', async () => {
    const { service, prisma, modulos, ponto } = ambiente();
    modulos.estaAtivo.mockResolvedValue(false);
    ponto.carregarVinculos.mockResolvedValue([admitido]);
    ponto.carregarAusencias.mockResolvedValue(
      new Map([
        [
          'a',
          [
            feriasEm('2026-03-05', '2026-03-06'),
            feriasEm('2026-03-20', '2026-03-24'),
          ],
        ],
      ]),
    );
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    const dados = recibo.consolidacoes[0].dados as Record<string, unknown>;
    expect(dados.pendencias).toEqual(expect.arrayContaining(['ferias']));
    expect(dados).not.toHaveProperty('ferias');
  });
});
