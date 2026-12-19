import { PanoramaPessoasService } from './panorama-pessoas.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USU = '77777777-8888-4999-9aaa-bbbbbbbbbbbb';
const EMP = '22222222-3333-4444-8555-666666666666';
// 01:00Z de 2/jun ainda e 22:00 de 1/jun em Sao Paulo: hoje = 2026-06-01.
const AGORA = new Date('2026-06-02T01:00:00Z');
const HOJE = '2026-06-01';

type Vinculo = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
  situacao: 'ATIVO' | 'DESLIGADO';
  admissaoId: string | null;
  area: string | null;
  gestorVinculoId: string | null;
};

const vinculo = (id: string, over: Partial<Vinculo> = {}): Vinculo => ({
  id,
  pessoaId: 'p-' + id,
  empresaClienteId: EMP,
  cargo: 'Analista',
  dataAdmissao: '2025-01-02',
  dataDesligamento: null,
  situacao: 'ATIVO',
  admissaoId: null,
  area: null,
  gestorVinculoId: null,
  ...over,
});

const MES_PONTO = {
  dias: [{ dia: '2026-06-01' }, { dia: '2026-06-02' }],
  trabalhadoMin: 480,
  saldoMesMin: -30,
  saldoBancoMin: 120,
  pendencias: ['2026-06-01', '2026-06-02', '2026-06-03'],
};

function montar(opcoes: {
  ponto?: boolean;
  ferias?: boolean;
  dp?: boolean;
  vinculos?: Vinculo[];
  saldos?: Map<string, number>;
  emFerias?: string[];
  pedidos?: string[];
  afastamentos?: Record<string, { itens: unknown[]; ilegiveis: number }>;
}) {
  const tx = {
    ausencia: {
      findMany: jest.fn((args: { where: { tipo?: string } }) =>
        Promise.resolve(
          args.where.tipo === 'FERIAS'
            ? (opcoes.emFerias ?? []).map((v) => ({ vinculoId: v }))
            : (opcoes.pedidos ?? []).map((v) => ({ vinculoId: v })),
        ),
      ),
    },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const modulos = {
    estaAtivo: jest.fn((_tx: unknown, _e: string, m: string) =>
      Promise.resolve(
        m === 'PONTO'
          ? (opcoes.ponto ?? true)
          : m === 'FERIAS'
            ? (opcoes.ferias ?? true)
            : (opcoes.dp ?? true),
      ),
    ),
  };
  const detalhe = {
    id: 'pes-1',
    nome: 'Jose da Silva',
    cpf: null,
    rg: null,
    nascimento: null,
    endereco: null,
    telefone: null,
    vinculos: opcoes.vinculos ?? [vinculo('v1'), vinculo('v2')],
    admissoes: [],
    documentosVencimento: { vencendo: 0, vencidos: 0 },
  };
  const cadastro = {
    obter: jest.fn(() => Promise.resolve(detalhe)),
  };
  const saldoFerias = {
    saldosEmLote: jest.fn(() =>
      Promise.resolve(opcoes.saldos ?? new Map([['v1', 18]])),
    ),
  };
  const afastamentos = {
    listar: jest.fn(
      (
        _tx: unknown,
        _ator: unknown,
        dto: { vinculoId: string },
      ): Promise<unknown> =>
        Promise.resolve(
          opcoes.afastamentos?.[dto.vinculoId] ?? {
            itens: [
              {
                id: 'afs-1',
                especie: 'DOENCA',
                inicio: '2026-05-20',
                fim: null,
                alertaCat: false,
              },
            ],
            ilegiveis: 0,
          },
        ),
    ),
  };
  const marcacoes = {
    mes: jest.fn(() => Promise.resolve(MES_PONTO)),
  };
  const service = new PanoramaPessoasService(
    tenant as never,
    modulos as never,
    cadastro as never,
    saldoFerias as never,
    afastamentos as never,
    marcacoes as never,
    () => AGORA,
  );
  return {
    service,
    tx,
    cadastro,
    saldoFerias,
    afastamentos,
    marcacoes,
  };
}

describe('PanoramaPessoasService', () => {
  it('devolve o detalhe + blocos por vinculo: ponto em totais, ferias e afastamentos projetados (P1, P2)', async () => {
    const { service, cadastro, marcacoes } = montar({});
    const saida = await service.panorama(ESC, USU, 'pes-1');
    // base reusa o obter (mesmo 404, mesmo LEU de Pessoa la dentro) — uma vez so.
    expect(cadastro.obter).toHaveBeenCalledTimes(1);
    expect(saida.id).toBe('pes-1');
    expect(saida.nome).toBe('Jose da Silva');
    expect(saida.panorama.data).toBe(HOJE);
    expect(saida.panorama.porVinculo).toEqual([
      {
        vinculoId: 'v1',
        empresaClienteId: EMP,
        ponto: {
          referencia: '2026-06',
          trabalhadoMin: 480,
          saldoMesMin: -30,
          saldoBancoMin: 120,
          qtdPendencias: 3,
        },
        ferias: { saldoDias: 18, emFerias: false, pedidosPendentes: 0 },
        afastamentos: {
          abertos: [
            {
              id: 'afs-1',
              especie: 'DOENCA',
              inicio: '2026-05-20',
              fim: null,
              alertaCat: false,
            },
          ],
          ilegiveis: 0,
        },
      },
      // v2 sem saldo na planilha: zero explicito, nunca null dentro do bloco.
      {
        vinculoId: 'v2',
        empresaClienteId: EMP,
        ponto: {
          referencia: '2026-06',
          trabalhadoMin: 480,
          saldoMesMin: -30,
          saldoBancoMin: 120,
          qtdPendencias: 3,
        },
        ferias: { saldoDias: 0, emFerias: false, pedidosPendentes: 0 },
        afastamentos: {
          abertos: [
            {
              id: 'afs-1',
              especie: 'DOENCA',
              inicio: '2026-05-20',
              fim: null,
              alertaCat: false,
            },
          ],
          ilegiveis: 0,
        },
      },
    ]);
    // P2: as marcacoes cruas (dias) nunca sobem.
    for (const bloco of saida.panorama.porVinculo) {
      expect(bloco.ponto).not.toHaveProperty('dias');
    }
    expect(marcacoes.mes).toHaveBeenCalledWith(ESC, 'v1', '2026-06');
    expect(marcacoes.mes).toHaveBeenCalledWith(ESC, 'v2', '2026-06');
  });

  it('mes query vai ao ponto e vira referencia; hoje quando ausente', async () => {
    const { service, marcacoes } = montar({});
    const saida = await service.panorama(ESC, USU, 'pes-1', '2026-04');
    expect(marcacoes.mes).toHaveBeenCalledWith(ESC, 'v1', '2026-04');
    expect(saida.panorama.porVinculo[0]?.ponto?.referencia).toBe('2026-04');
  });

  it('modulo PONTO desligado: ponto null, nada do ponto e consultado; ferias segue (padrao do painel)', async () => {
    const { service, marcacoes, saldoFerias } = montar({ ponto: false });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    expect(saida.panorama.porVinculo[0]?.ponto).toBeNull();
    expect(marcacoes.mes).not.toHaveBeenCalled();
    expect(saldoFerias.saldosEmLote).toHaveBeenCalled();
    expect(saida.panorama.porVinculo[0]?.ferias).not.toBeNull();
  });

  it('FERIAS e DP desligados: blocos null sem quebrar; sem modulo nenhum, so o detalhe + zeros', async () => {
    const { service, tx, afastamentos } = montar({
      ferias: false,
      dp: false,
    });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    expect(saida.panorama.porVinculo[0]?.ferias).toBeNull();
    expect(saida.panorama.porVinculo[0]?.afastamentos).toBeNull();
    expect(afastamentos.listar).not.toHaveBeenCalled();
    // sem FERIAS ativo: nenhuma consulta de ausencia (nem a de pedido).
    expect(tx.ausencia.findMany).not.toHaveBeenCalled();
    // o envelope do detalhe continua inteiro.
    expect(saida.vinculos).toHaveLength(2);
  });

  it('vinculo desligado: ponto e ferias null, afastamentos presentes (P3)', async () => {
    const { service, marcacoes } = montar({
      vinculos: [
        vinculo('v1'),
        vinculo('v9', {
          situacao: 'DESLIGADO',
          dataDesligamento: '2026-03-10',
        }),
      ],
    });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    const desligado = saida.panorama.porVinculo[1];
    expect(desligado.vinculoId).toBe('v9');
    expect(desligado.ponto).toBeNull();
    expect(desligado.ferias).toBeNull();
    expect(desligado.afastamentos?.abertos).toHaveLength(1);
    // o ponto so foi chamado para o ativo.
    expect(marcacoes.mes).toHaveBeenCalledTimes(1);
    expect(marcacoes.mes).toHaveBeenCalledWith(ESC, 'v1', '2026-06');
  });

  it('emFerias e pedidosPendentes vem por vinculo, contados cada um', async () => {
    const { service } = montar({
      emFerias: ['v1'],
      pedidos: ['v1', 'v1', 'v2'],
    });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    expect(saida.panorama.porVinculo[0]?.ferias).toMatchObject({
      saldoDias: 18,
      emFerias: true,
      pedidosPendentes: 2,
    });
    expect(saida.panorama.porVinculo[1]?.ferias).toMatchObject({
      emFerias: false,
      pedidosPendentes: 1,
    });
  });

  it('afastamentos: uma chamada por vinculo com estado aberto e a projecao minimalista passa', async () => {
    const { service, afastamentos } = montar({
      afastamentos: {
        v1: {
          itens: [
            {
              id: 'afs-1',
              especie: 'ACIDENTE_TRABALHO',
              inicio: '2026-05-01',
              fim: null,
              alertaCat: true,
            },
          ],
          ilegiveis: 2,
        },
        v2: { itens: [], ilegiveis: 0 },
      },
    });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    expect(afastamentos.listar).toHaveBeenCalledTimes(2);
    expect(afastamentos.listar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId: ESC, usuarioId: USU },
      { vinculoId: 'v2', estado: 'aberto' },
    );
    expect(saida.panorama.porVinculo[0]?.afastamentos).toEqual({
      abertos: [
        {
          id: 'afs-1',
          especie: 'ACIDENTE_TRABALHO',
          inicio: '2026-05-01',
          fim: null,
          alertaCat: true,
        },
      ],
      ilegiveis: 2,
    });
    expect(saida.panorama.porVinculo[1]?.afastamentos).toEqual({
      abertos: [],
      ilegiveis: 0,
    });
  });

  it('pessoa sem vinculo algum: panorama com lista vazia, sem consulta de ausencia', async () => {
    const { service, tx, saldoFerias } = montar({ vinculos: [] });
    const saida = await service.panorama(ESC, USU, 'pes-1');
    expect(saida.panorama.porVinculo).toEqual([]);
    expect(tx.ausencia.findMany).not.toHaveBeenCalled();
    // sem ativos: o saldo em lote e chamado com lista vazia (o service corta cedo).
    expect(saldoFerias.saldosEmLote).toHaveBeenCalledWith(
      expect.anything(),
      ESC,
      [],
      HOJE,
    );
  });
});
