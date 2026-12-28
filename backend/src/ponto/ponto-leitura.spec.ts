import { ModulosService } from '../modulos/modulos.service';
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';
import {
  PontoLeitura,
  LIMITE_VINCULOS,
  saldoBancoDo,
  visaoDoVinculo,
  vinculosAtivosEm,
} from './ponto-leitura';

// Fake de tx que conta cada consulta. O numero de consultas nao pode crescer com o numero de vinculos.
function txFalso(n: number) {
  const contagem: Record<string, number> = {};
  const conta = (nome: string, valor: unknown) => () => {
    contagem[nome] = (contagem[nome] ?? 0) + 1;
    return Promise.resolve(valor);
  };
  const vinculos = Array.from({ length: n }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    empresaClienteId: '00000000-0000-4000-8000-000000000001',
    dataAdmissao: new Date('2026-01-01T00:00:00Z'),
    dataDesligamento: null,
  }));
  const tx = {
    vinculo: {
      findMany: conta('vinculo', vinculos),
      groupBy: conta('vinculoAtivos', []),
    },
    diaNaoUtil: { findMany: conta('diaNaoUtil', []) },
    jornadaVinculo: { findMany: conta('jornada', []) },
    marcacaoPonto: { findMany: conta('marcacao', []) },
    ajusteBancoHoras: { groupBy: conta('ajuste', []) },
    ausencia: { findMany: conta('ausencia', []) },
    avisoPrevio: { findMany: conta('aviso', []) },
    configPontoExcecao: { findMany: conta('excecao', []) },
  };
  return { tx, contagem };
}

const modulosLigados = {
  estaAtivo: () => Promise.resolve(true),
} as unknown as ModulosService;

describe('PontoLeitura: leitura em lote', () => {
  it('numero de consultas nao cresce com o numero de vinculos', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const pequeno = txFalso(1);
    const grande = txFalso(300);
    await leitura.carregar(pequeno.tx as never, 'esc', {}, '2026-12-04');
    await leitura.carregar(grande.tx as never, 'esc', {}, '2026-12-04');
    const totalPequeno = Object.values(pequeno.contagem).reduce(
      (a, b) => a + b,
      0,
    );
    const totalGrande = Object.values(grande.contagem).reduce(
      (a, b) => a + b,
      0,
    );
    expect(totalGrande).toBe(totalPequeno);
    expect(totalGrande).toBeLessThanOrEqual(8);
  });

  it('sem vinculo, nao consulta marcacoes nem ausencias', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const { tx, contagem } = txFalso(0);
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04');
    expect(contagem.marcacao).toBeUndefined();
    expect(contagem.ausencia).toBeUndefined();
  });

  it('acima do teto de vinculos: 422 com mensagem para filtrar por empresa', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const { tx } = txFalso(LIMITE_VINCULOS + 1);
    await expect(
      leitura.carregar(tx as never, 'esc', {}, '2026-12-04'),
    ).rejects.toThrow('muitos vinculos: filtre por empresa');
  });

  it('com FERIAS desligado, nao consulta ausencias', async () => {
    const leitura = new PontoLeitura(
      {
        estaAtivo: () => Promise.resolve(false),
      } as unknown as ModulosService,
      new AvisoPrevioRepositorio(),
    );
    const { tx, contagem } = txFalso(2);
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04');
    expect(contagem.ausencia).toBeUndefined();
  });

  it('filtro de ativos: admitido depois de hoje e desligado antes de hoje ficam de fora (so a regra)', () => {
    const f = vinculosAtivosEm('2026-12-04', 'emp');
    expect(f).toMatchObject({ empresaClienteId: 'emp' });
  });
});

describe('PontoLeitura: corte dos ajustes', () => {
  const whereDoGroupBy = (groupBy: jest.Mock): { dia?: unknown } => {
    const [argumentos] = groupBy.mock.calls as [{ where: { dia?: unknown } }][];
    return argumentos[0].where;
  };
  const comGroupBy = () => {
    const { tx } = txFalso(1);
    const groupBy = jest.fn().mockResolvedValue([]);
    tx.ajusteBancoHoras.groupBy = groupBy;
    return { tx, groupBy };
  };

  it('sem corte pedido, o groupBy de ajustes nao limita por data (como antes)', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const { tx, groupBy } = comGroupBy();
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04');
    expect(whereDoGroupBy(groupBy).dia).toBeUndefined();
  });

  it('com corte pedido, o groupBy de ajustes limita ate hoje', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const { tx, groupBy } = comGroupBy();
    await leitura.carregar(
      tx as never,
      'esc',
      {},
      '2026-12-04',
      undefined,
      true,
    );
    expect(whereDoGroupBy(groupBy).dia).toEqual({
      lte: new Date('2026-12-04T00:00:00Z'),
    });
  });

  it('com periodo (de), o limite de ajustes e o mesmo de sempre', async () => {
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const { tx, groupBy } = comGroupBy();
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04', '2026-12-01');
    expect(whereDoGroupBy(groupBy).dia).toEqual({
      gte: new Date('2026-12-01T00:00:00Z'),
      lte: new Date('2026-12-04T00:00:00Z'),
    });
  });
});

describe('PontoLeitura: aviso trabalhado no saldo do banco', () => {
  const avisoLinha = (reducao: string) => ({
    id: 'a1',
    escritorioId: 'esc',
    vinculoId: '00000000-0000-4000-8000-000000000000',
    tipo: 'TRABALHADO',
    inicio: new Date('2026-11-01T00:00:00Z'),
    fim: new Date('2026-12-31T00:00:00Z'),
    reducao,
    criadoPorId: 'u1',
    criadoEm: new Date('2026-11-01T00:00:00Z'),
  });
  // Segunda 2026-12-07: entrada 540, saida 960, intervalo 60 = 6 h trabalhadas.
  const marcacaoSeisHoras = {
    id: 'm1',
    vinculoId: '00000000-0000-4000-8000-000000000000',
    dia: new Date('2026-12-07T00:00:00Z'),
    entrada: 540,
    saidaIntervalo: 720,
    retornoIntervalo: 780,
    saida: 960,
    observacao: null,
    origem: 'MANUAL',
    atualizadoEm: new Date('2026-12-07T00:00:00Z'),
  };
  const saldoCom = async (avisos: unknown[]) => {
    const { tx } = txFalso(1);
    tx.marcacaoPonto.findMany = () => Promise.resolve([marcacaoSeisHoras]);
    tx.avisoPrevio.findMany = () => Promise.resolve(avisos);
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    const l = await leitura.carregar(tx as never, 'esc', {}, '2026-12-08');
    return saldoBancoDo(visaoDoVinculo(l, l.vinculos[0]), '2026-12-08');
  };

  it('aviso DUAS_HORAS_POR_DIA reduz a jornada exigida: 6 h zera o saldo', async () => {
    expect(await saldoCom([avisoLinha('DUAS_HORAS_POR_DIA')])).toBe(0);
  });

  it('busca os avisos do escritorio que comecam ate hoje', async () => {
    const { tx } = txFalso(1);
    const findMany = jest.fn().mockResolvedValue([]);
    tx.avisoPrevio.findMany = findMany;
    const leitura = new PontoLeitura(
      modulosLigados,
      new AvisoPrevioRepositorio(),
    );
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-08');
    const [[{ where }]] = findMany.mock.calls as [[{ where: unknown }]];
    expect(where).toMatchObject({
      escritorioId: 'esc',
      inicio: { lte: new Date('2026-12-08T00:00:00Z') },
    });
  });

  it('sem aviso, as mesmas 6 h geram -120', async () => {
    expect(await saldoCom([])).toBe(-120);
  });
});
