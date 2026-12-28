import type { Prisma } from '@prisma/client';
import type { ModulosService } from '../modulos/modulos.service';
import type { CriptografiaService } from '../criptografia/criptografia.service';
import type { Leitura, PontoLeitura } from '../ponto/ponto-leitura';
import type { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CompetenciasController } from './competencias.controller';
import { CompetenciasService } from './competencias.service';
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';
import { consolidarPonto } from './regras/consolidacao-ponto';
import { cindirMes } from './regras/afastamentos';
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

function ambiente(
  estado = 'ABERTA',
  avisos: AvisoPrevioRepositorio = new AvisoPrevioRepositorio(),
) {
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
    avisos: new Map(),
    empresasExcecao: new Set(),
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
    ajusteTardio: { findMany: jest.fn().mockResolvedValue([]) },
    avisoPrevio: { findMany: jest.fn().mockResolvedValue([]) },
    mestreFolha: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'mestre-b',
          convencaoFolhaId: null,
          vinculoId: 'b',
          limiteHeMensalMinutos: 60,
          tetoHeMensalMinutos: null,
          noturnoDas: '19:00',
          noturnoAte: '05:00',
        },
      ]),
    },
    ausencia: { findMany: jest.fn().mockResolvedValue([]) },
    afastamento: { findMany: jest.fn().mockResolvedValue([]) },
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
  const convencoes = { resolverEmLote: jest.fn().mockResolvedValue(new Map()) };
  const service = new CompetenciasService(
    auditoria,
    ponto as unknown as PontoLeitura,
    modulos as unknown as ModulosService,
    criptografia as unknown as CriptografiaService,
    () => data,
    convencoes as never,
    avisos,
  );
  return {
    service,
    tx,
    prisma: tx as unknown as Prisma.TransactionClient,
    ponto,
    convencoes,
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

const MOTIVO = 'fechamento com verba lancada a maior';

// tx do fechamento: conta linhas (todas ou de liquido negativo) e ecoa o update.
type TxFechamento = ReturnType<typeof ambiente>['tx'] & {
  folhaLinha: { count: jest.Mock; findMany: jest.Mock };
  adiantamentoFolha: { groupBy: jest.Mock };
};
function paraFechar(estado = 'CALCULADA', negativas = 0, linhas = 0) {
  const amb = ambiente(estado);
  Object.assign(amb.tx, {
    adiantamentoFolha: { groupBy: jest.fn().mockResolvedValue([]) },
    descontoFolha: { findMany: jest.fn().mockResolvedValue([]) },
    folhaLinha: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn((args: { where: { liquido?: unknown } }) =>
        Promise.resolve(args.where.liquido ? negativas : linhas),
      ),
    },
    competenciaFolha: {
      update: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...args.data }),
      ),
    },
  });
  return { ...amb, tx: amb.tx as TxFechamento };
}

describe('fechar competencia (task 11)', () => {
  it('fecha competencia calculada, grava fechadaEm e arqueta CONCLUIU', async () => {
    const { service, prisma, tx, auditoria } = paraFechar();
    const recibo = await service.fechar(prisma, ator, 'competencia');
    expect(recibo).toEqual({
      id: 'competencia',
      estado: 'FECHADA',
      fechadaEm: data,
    });
    expect(tx.folhaLinha.count).toHaveBeenCalledWith({
      where: {
        competenciaId: 'competencia',
        escritorioId: 'escritorio',
        liquido: { lt: 0 },
      },
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      prisma,
      ator,
      'CONCLUIU',
      'CompetenciaFolha',
      'competencia',
    );
  });

  it('exige recálculo quando o total de adiantamentos ainda não está na linha', async () => {
    const { service, prisma, tx, auditoria } = paraFechar();
    tx.adiantamentoFolha.groupBy.mockResolvedValue([
      { vinculoId: 'vinculo', _sum: { valor: 900 } },
    ]);
    tx.folhaLinha.findMany.mockResolvedValue([
      { vinculoId: 'vinculo', verbas: [{ valor: 800 }] },
    ]);
    await expect(service.fechar(prisma, ator, 'competencia')).rejects.toThrow(
      'adiantamentos alterados. recalcule a competencia',
    );
    expect(tx.competenciaFolha.update).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
    tx.folhaLinha.findMany.mockResolvedValue([
      { vinculoId: 'vinculo', verbas: [{ valor: 900 }] },
    ]);
    await expect(
      service.fechar(prisma, ator, 'competencia'),
    ).resolves.toMatchObject({ estado: 'FECHADA' });
  });

  it('linha de liquido negativo bloqueia o fechamento sem gravar nada', async () => {
    const { service, prisma, tx, auditoria } = paraFechar('CALCULADA', 1);
    await expect(service.fechar(prisma, ator, 'competencia')).rejects.toThrow(
      'competencia com linha de liquido negativo',
    );
    expect(tx.competenciaFolha.update).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('fechar sem calcular (consolidada) e transicao invalida', async () => {
    const { service, prisma } = paraFechar('CONSOLIDADA');
    await expect(service.fechar(prisma, ator, 'competencia')).rejects.toThrow(
      'transicao invalida',
    );
  });
});

describe('guarda unica de competencia fechada (task 11)', () => {
  const mutantes: Array<'consolidar' | 'corrigir' | 'calcular' | 'fechar'> = [
    'consolidar',
    'corrigir',
    'calcular',
    'fechar',
  ];
  it.each(mutantes)(
    'nenhum mutante (%s) passa por competencia FECHADA',
    async (operacao) => {
      const { service, prisma } = paraFechar('FECHADA');
      await expect(
        service.travarPara(prisma, ator, 'competencia', operacao),
      ).rejects.toThrow('competencia fechada');
    },
  );

  it('reabrir aceita FECHADA e recusa o resto com transicao invalida', async () => {
    const fechada = paraFechar('FECHADA');
    await expect(
      fechada.service.travarPara(
        fechada.prisma,
        ator,
        'competencia',
        'reabrir',
      ),
    ).resolves.toMatchObject({ estado: 'FECHADA' });
    const calculada = paraFechar('CALCULADA');
    await expect(
      calculada.service.travarPara(
        calculada.prisma,
        ator,
        'competencia',
        'reabrir',
      ),
    ).rejects.toThrow('transicao invalida');
  });
});

describe('reabrir competencia (task 11)', () => {
  it('reabre FECHADA com motivo, arqueta REABRIU e a contagem de linhas', async () => {
    const { service, prisma, tx, auditoria } = paraFechar('FECHADA', 0, 2);
    const recibo = await service.reabrir(prisma, ator, 'competencia', {
      motivo: MOTIVO,
    });
    expect(recibo).toEqual({
      id: 'competencia',
      estado: 'CALCULADA',
      motivoReabertura: MOTIVO,
      linhasReabertas: 2,
    });
    expect(tx.competenciaFolha.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          estado: 'CALCULADA',
          motivoReabertura: MOTIVO,
          fechadaEm: null,
        },
      }),
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      prisma,
      ator,
      'REABRIU',
      'CompetenciaFolha',
      'competencia',
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      prisma,
      ator,
      'REGISTROU',
      'FolhaLinha',
    );
  });

  it('reabrir competencia sem linhas nao arqueta FolhaLinha', async () => {
    const { service, prisma, auditoria } = paraFechar('FECHADA', 0, 0);
    await service.reabrir(prisma, ator, 'competencia', { motivo: MOTIVO });
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
  });
});

it('teto do mestre chega ao consolidarPonto: excedente aparece no consolidado', async () => {
  const { service, tx, prisma } = ambiente();
  tx.mestreFolha.findMany.mockResolvedValueOnce([
    {
      id: 'mestre-b',
      convencaoFolhaId: null,
      vinculoId: 'b',
      limiteHeMensalMinutos: 60,
      tetoHeMensalMinutos: 100,
      noturnoDas: '19:00',
      noturnoAte: '05:00',
    },
  ]);
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.consolidacoes[1].dados).toMatchObject({
    vinculoId: 'b',
    minutosHe50: 60,
    minutosHe100: 60,
    minutosHeAcimaDoTeto: 20,
  });
});

it('consolida HE com o limite convencional em uma consulta em lote', async () => {
  const { service, prisma, convencoes } = ambiente();
  convencoes.resolverEmLote.mockResolvedValue(
    new Map([
      [
        'mestre-b',
        {
          id: 'conv',
          nome: 'CCT',
          de: '2026-03-01',
          ate: null,
          parametros: { limiteHeMensalMinutos: 100 },
        },
      ],
    ]),
  );
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  expect(recibo.consolidacoes[1].dados).toMatchObject({
    minutosHe50: 100,
    minutosHe100: 20,
  });
  expect(convencoes.resolverEmLote).toHaveBeenCalledTimes(1);
});

describe('afastamento registrado no DP (Afastamento) na folha', () => {
  const dias = Array.from(
    { length: 31 },
    (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`,
  );
  const auxilioDp = (over: Record<string, unknown> = {}) => ({
    id: 'afastamento-dp',
    vinculoId: 'a',
    ausenciaOrigemId: null,
    inicio: new Date('2026-03-01T00:00:00Z'),
    fim: new Date('2026-03-20T00:00:00Z'),
    especieCifrada: 'AUXILIO_DOENCA',
    ...over,
  });
  const licencaDeAuxilio = {
    id: 'licenca',
    vinculoId: 'a',
    inicio: new Date('2026-03-01T00:00:00Z'),
    fim: new Date('2026-03-20T00:00:00Z'),
    especie: 'AUXILIO_DOENCA',
  };
  const licencaNoPonto = {
    id: 'licenca',
    tipo: 'LICENCA',
    inicio: '2026-03-01',
    fim: '2026-03-20',
  };
  const dpLigado = (
    modulos: { estaAtivo: jest.Mock },
    ligado: boolean,
  ): void => {
    modulos.estaAtivo.mockImplementation(
      (_tx: unknown, _escritorio: unknown, modulo: string) =>
        Promise.resolve(modulo !== 'DP' || ligado),
    );
  };
  const doVinculo = (
    recibo: { consolidacoes: { vinculoId: string; dados: unknown }[] },
    id: string,
  ) =>
    recibo.consolidacoes.find((linha) => linha.vinculoId === id)?.dados as {
      afastamentos: { categoria: string; inicio: string; fim: string | null }[];
    };

  it('cinde o mes do Afastamento do DP igual a uma licenca equivalente', async () => {
    const licenca = ambiente();
    licenca.tx.ausencia.findMany.mockResolvedValue([licencaDeAuxilio]);
    licenca.leitura.ausencias.set('a', [licencaNoPonto]);
    const porLicenca = doVinculo(
      await licenca.service.consolidar(licenca.prisma, ator, 'competencia'),
      'a',
    );

    const dp = ambiente();
    dp.tx.afastamento.findMany.mockResolvedValue([auxilioDp()]);
    const porDp = doVinculo(
      await dp.service.consolidar(dp.prisma, ator, 'competencia'),
      'a',
    );

    expect(porDp.afastamentos).toEqual(porLicenca.afastamentos);
    expect(cindirMes(dias, porDp.afastamentos)).toEqual({
      EMPRESA: 15,
      INSS: 5,
      MATERNIDADE: 0,
      SEM_REMUNERACAO: 0,
    });
  });

  it('conta uma vez quando o Afastamento deriva de uma licenca', async () => {
    const { service, prisma, tx, leitura } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({
        ausenciaOrigemId: 'licenca',
        fim: new Date('2026-03-25T00:00:00Z'),
      }),
    ]);
    tx.ausencia.findMany.mockResolvedValue([licencaDeAuxilio]);
    leitura.ausencias.set('a', [licencaNoPonto]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    );
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-25' },
    ]);
  });

  it('com o modulo DP desligado nao consulta afastamento e mantem o resultado de hoje', async () => {
    const { service, prisma, tx, modulos } = ambiente();
    dpLigado(modulos, false);
    tx.afastamento.findMany.mockResolvedValue([auxilioDp()]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    );
    expect(tx.afastamento.findMany).not.toHaveBeenCalled();
    expect(dados.afastamentos).toEqual([]);
  });

  it('afastamento aberto vale ate o fim da competencia', async () => {
    const { service, prisma, tx } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({ inicio: new Date('2026-03-10T00:00:00Z'), fim: null }),
    ]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    );
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-10', fim: '2026-03-31' },
    ]);
  });

  it('afastamento de outro vinculo nao vaza para este vinculo', async () => {
    const { service, prisma, tx } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([auxilioDp({ vinculoId: 'b' })]);
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    expect(doVinculo(recibo, 'a').afastamentos).toEqual([]);
    expect(doVinculo(recibo, 'b').afastamentos).toHaveLength(1);
  });

  it('registra auditoria de leitura de Afastamento so quando leu', async () => {
    const lendo = ambiente();
    lendo.tx.afastamento.findMany.mockResolvedValue([auxilioDp()]);
    await lendo.service.consolidar(lendo.prisma, ator, 'competencia');
    expect(lendo.auditoria.registrar).toHaveBeenCalledWith(
      lendo.prisma,
      ator,
      'LEU',
      'Afastamento',
    );

    const vazio = ambiente();
    await vazio.service.consolidar(vazio.prisma, ator, 'competencia');
    expect(vazio.auditoria.registrar).not.toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'LEU',
      'Afastamento',
    );
  });

  it('isola a leitura por escritorio e pelos vinculos da competencia', async () => {
    const { service, prisma, tx } = ambiente();
    await service.consolidar(prisma, ator, 'competencia');
    const [{ where }] = tx.afastamento.findMany.mock.calls[0] as [
      { where: object },
    ];
    expect(where).toMatchObject({
      escritorioId: 'escritorio',
      vinculoId: { in: ['a', 'b', 'c'] },
    });
  });

  it('janela de leitura inclui afastamento que termina ate 60 dias antes da competencia', async () => {
    const { service, prisma, tx } = ambiente();
    await service.consolidar(prisma, ator, 'competencia');
    const [{ where }] = tx.afastamento.findMany.mock.calls[0] as [
      { where: object },
    ];
    expect(where).toMatchObject({
      OR: [{ fim: null }, { fim: { gte: new Date('2025-12-31T00:00:00Z') } }],
    });
  });

  it('afastamento do DP que termina 60 dias antes da competencia alimenta a prorrogacao', async () => {
    const { service, prisma, tx } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({
        id: 'anterior',
        inicio: new Date('2025-11-01T00:00:00Z'),
        fim: new Date('2025-12-31T00:00:00Z'),
      }),
      auxilioDp(),
    ]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    ) as unknown as { pendencias: string[] };
    expect(dados.pendencias).toContain('afastamentos');
  });

  it('afastamento do DP que termina 61 dias antes da competencia nao e prorrogacao', async () => {
    const { service, prisma, tx } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({
        id: 'anterior',
        inicio: new Date('2025-11-01T00:00:00Z'),
        fim: new Date('2025-12-30T00:00:00Z'),
      }),
      auxilioDp(),
    ]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    ) as unknown as { pendencias: string[] };
    expect(dados.pendencias).not.toContain('afastamentos');
  });

  it('sem PONTO, o Afastamento do DP cinde o mes como a licenca equivalente', async () => {
    const { service, prisma, tx, modulos, ponto } = ambiente();
    modulos.estaAtivo.mockImplementation(
      (_tx: unknown, _escritorio: unknown, modulo: string) =>
        Promise.resolve(modulo !== 'PONTO'),
    );
    ponto.carregarAusencias.mockResolvedValue(new Map());
    tx.afastamento.findMany.mockResolvedValue([auxilioDp()]);
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    expect(ponto.carregar).not.toHaveBeenCalled();
    expect(recibo.avisos).toEqual(['modulo ponto desligado']);
    expect(doVinculo(recibo, 'a').afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-20' },
    ]);
  });

  it('atestado de origem sai da folha: sem pendencia de afastamento e sem falta com atestado', async () => {
    const { service, prisma, tx, leitura } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({ ausenciaOrigemId: 'atestado' }),
    ]);
    leitura.ausencias.set('a', [
      {
        id: 'atestado',
        tipo: 'ATESTADO',
        inicio: '2026-03-01',
        fim: '2026-03-20',
      },
    ]);
    const dados = doVinculo(
      await service.consolidar(prisma, ator, 'competencia'),
      'a',
    ) as unknown as { pendencias: string[]; faltasComAtestado: number };
    expect(dados.pendencias).not.toContain('afastamentos');
    expect(dados.faltasComAtestado).toBe(0);
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-20' },
    ]);
  });

  const avisosDeOrigem = (avisos: string[]) =>
    avisos.filter((aviso) => aviso.startsWith('atestado de origem'));

  it('avisa uma vez por vinculo quando o afastamento cobre menos que o atestado de origem', async () => {
    const { service, prisma, tx, leitura } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({
        ausenciaOrigemId: 'atestado',
        fim: new Date('2026-03-10T00:00:00Z'),
      }),
    ]);
    leitura.ausencias.set('a', [
      {
        id: 'atestado',
        tipo: 'ATESTADO',
        inicio: '2026-03-01',
        fim: '2026-03-20',
      },
    ]);
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    expect(avisosDeOrigem(recibo.avisos)).toEqual([
      'atestado de origem tem dias fora do afastamento: conferir o lancamento',
    ]);
  });

  it('nao avisa quando o afastamento cobre todo o atestado de origem', async () => {
    const { service, prisma, tx, leitura } = ambiente();
    tx.afastamento.findMany.mockResolvedValue([
      auxilioDp({
        ausenciaOrigemId: 'atestado',
        fim: new Date('2026-03-25T00:00:00Z'),
      }),
    ]);
    leitura.ausencias.set('a', [
      {
        id: 'atestado',
        tipo: 'ATESTADO',
        inicio: '2026-03-01',
        fim: '2026-03-20',
      },
    ]);
    const recibo = await service.consolidar(prisma, ator, 'competencia');
    expect(avisosDeOrigem(recibo.avisos)).toEqual([]);
  });
});

describe('ajustes tardios do periodo', () => {
  const periodoDeMarco = { de: '2026-03-01', ate: '2026-03-31' };
  const registroTardio = (
    dia: string,
    competencia: string,
    tipo = 'ALTEROU',
  ) => ({
    vinculoId: 'a',
    dia: new Date(`${dia}T00:00:00Z`),
    competencia,
    tipo,
  });

  it('sem registros devolve nenhum ajuste e nenhum aviso', async () => {
    const { service, prisma } = ambiente();
    const ajustes = await service['ajustesTardiosDoPeriodo'](
      prisma,
      ator.escritorioId,
      ['a'],
      periodoDeMarco,
    );
    expect(ajustes.porVinculo.get('a')).toBeUndefined();
    expect(ajustes.avisos).toEqual([]);
  });

  it('busca so competencias anteriores ao mes do periodo e criacao na janela', async () => {
    const { service, tx, prisma } = ambiente();
    await service['ajustesTardiosDoPeriodo'](
      prisma,
      ator.escritorioId,
      ['a', 'b'],
      periodoDeMarco,
    );
    const [consulta] = tx.ajusteTardio.findMany.mock.calls[0] as [
      { where: Record<string, unknown>; select: Record<string, boolean> },
    ];
    expect(consulta.where).toMatchObject({
      escritorioId: ator.escritorioId,
      vinculoId: { in: ['a', 'b'] },
      competencia: { lt: '2026-03' },
    });
    expect(consulta.select).toEqual({
      vinculoId: true,
      dia: true,
      competencia: true,
      tipo: true,
    });
  });

  it('conta dias distintos por vinculo', async () => {
    const { service, tx, prisma } = ambiente();
    tx.ajusteTardio.findMany.mockResolvedValueOnce([
      registroTardio('2026-02-10', '2026-02'),
      registroTardio('2026-02-10', '2026-02', 'EXCLUIU'),
      registroTardio('2026-02-11', '2026-02'),
    ]);
    const ajustes = await service['ajustesTardiosDoPeriodo'](
      prisma,
      ator.escritorioId,
      ['a'],
      periodoDeMarco,
    );
    expect(ajustes.porVinculo.get('a')).toBe(2);
  });

  it('avisa cada competencia afetada em ordem', async () => {
    const { service, tx, prisma } = ambiente();
    tx.ajusteTardio.findMany.mockResolvedValueOnce([
      registroTardio('2026-02-10', '2026-02'),
      registroTardio('2026-01-05', '2026-01'),
    ]);
    const ajustes = await service['ajustesTardiosDoPeriodo'](
      prisma,
      ator.escritorioId,
      ['a'],
      periodoDeMarco,
    );
    expect(ajustes.avisos).toEqual([
      'ajuste tardio de 2026-01: acertar por estorno',
      'ajuste tardio de 2026-02: acertar por estorno',
    ]);
  });
});

it('sem banco de horas no mestre nao carrega o historico; com a flag carrega so o saldo anterior', async () => {
  const sem = ambiente();
  await sem.service.consolidar(sem.prisma, ator, 'competencia');
  expect(sem.ponto.carregar).toHaveBeenCalledTimes(1);

  const com = ambiente();
  com.tx.mestreFolha.findMany.mockResolvedValueOnce([
    {
      id: 'mestre-b',
      convencaoFolhaId: null,
      vinculoId: 'b',
      limiteHeMensalMinutos: 60,
      tetoHeMensalMinutos: null,
      usaBancoDeHoras: true,
      noturnoDas: '19:00',
      noturnoAte: '05:00',
    },
  ]);
  await com.service.consolidar(com.prisma, ator, 'competencia');
  expect(com.ponto.carregar).toHaveBeenCalledTimes(2);
  expect(com.ponto.carregar).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.any(String),
    { AND: [expect.anything(), { id: { in: ['b'] } }] },
    expect.any(String),
    undefined,
    true,
  );
});

it('correcao que deixa HE abaixo de compensadas + excedentes volta 400 com mensagem clara', async () => {
  const { service, tx, prisma } = ambiente('CONSOLIDADA');
  const dados = {
    ...snapshotZerado('a'),
    minutosHe50: 150,
    horasCompensadasMinutos: 100,
    horasExcedentesMinutos: 50,
  };
  tx.consolidacaoVinculo.findUnique
    .mockResolvedValueOnce({ competenciaId: 'competencia' })
    .mockResolvedValueOnce({
      id: 'consolidacao',
      competenciaId: 'competencia',
      vinculoId: 'a',
      dados,
    });
  await expect(
    service.corrigirLancamento(prisma, ator, 'consolidacao', {
      minutosHe50: 100,
    }),
  ).rejects.toThrow('correcao invalida: campo nao editavel');
  expect(tx.consolidacaoVinculo.update).not.toHaveBeenCalled();
});

it('aviso do vinculo chega a consolidarPonto e muda as horas extras', async () => {
  const aviso = {
    id: 'aviso',
    vinculoId: 'a',
    tipo: 'TRABALHADO',
    inicio: '2026-03-01',
    fim: '2026-03-31',
    reducao: 'DUAS_HORAS_POR_DIA',
    criadoPorId: 'usuario',
    criadoEm: '2026-03-01T00:00:00.000Z',
  };
  const repo = {
    doVinculosAtePeriodo: jest.fn().mockResolvedValue(new Map([['a', aviso]])),
  } as unknown as AvisoPrevioRepositorio;
  const { service, prisma } = ambiente('ABERTA', repo);
  const recibo = await service.consolidar(prisma, ator, 'competencia');
  const linhaA = recibo.consolidacoes
    .map((l) => l.dados)
    .find((d) => d.vinculoId === 'a');
  expect(linhaA).toMatchObject({ minutosHe50: 240 });
});
