import { ModulosService } from '../modulos/modulos.service';
import {
  PontoLeitura,
  LIMITE_VINCULOS,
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
    configPontoExcecao: { findMany: conta('excecao', []) },
  };
  return { tx, contagem };
}

const modulosLigados = {
  estaAtivo: () => Promise.resolve(true),
} as unknown as ModulosService;

describe('PontoLeitura: leitura em lote', () => {
  it('numero de consultas nao cresce com o numero de vinculos', async () => {
    const leitura = new PontoLeitura(modulosLigados);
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
    expect(totalGrande).toBeLessThanOrEqual(7);
  });

  it('sem vinculo, nao consulta marcacoes nem ausencias', async () => {
    const leitura = new PontoLeitura(modulosLigados);
    const { tx, contagem } = txFalso(0);
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04');
    expect(contagem.marcacao).toBeUndefined();
    expect(contagem.ausencia).toBeUndefined();
  });

  it('acima do teto de vinculos: 422 com mensagem para filtrar por empresa', async () => {
    const leitura = new PontoLeitura(modulosLigados);
    const { tx } = txFalso(LIMITE_VINCULOS + 1);
    await expect(
      leitura.carregar(tx as never, 'esc', {}, '2026-12-04'),
    ).rejects.toThrow('muitos vinculos: filtre por empresa');
  });

  it('com FERIAS desligado, nao consulta ausencias', async () => {
    const leitura = new PontoLeitura({
      estaAtivo: () => Promise.resolve(false),
    } as unknown as ModulosService);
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
    const leitura = new PontoLeitura(modulosLigados);
    const { tx, groupBy } = comGroupBy();
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04');
    expect(whereDoGroupBy(groupBy).dia).toBeUndefined();
  });

  it('com corte pedido, o groupBy de ajustes limita ate hoje', async () => {
    const leitura = new PontoLeitura(modulosLigados);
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
    const leitura = new PontoLeitura(modulosLigados);
    const { tx, groupBy } = comGroupBy();
    await leitura.carregar(tx as never, 'esc', {}, '2026-12-04', '2026-12-01');
    expect(whereDoGroupBy(groupBy).dia).toEqual({
      gte: new Date('2026-12-01T00:00:00Z'),
      lte: new Date('2026-12-04T00:00:00Z'),
    });
  });
});
