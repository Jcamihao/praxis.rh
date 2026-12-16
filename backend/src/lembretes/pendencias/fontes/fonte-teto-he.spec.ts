import { hojeEmSaoPaulo } from '../../../comum/datas';
import { FonteTetoHe } from './fonte-teto-he';

// A fonte filtra no banco (consolidacao com excedente > 0 em competencia ABERTA ou CONSOLIDADA);
// o que ela recebe do findMany ela mapeia. Os testes controlam o findMany e conferem filtro,
// mapeamento, prazo (fim da competencia + 5, clamp no hoje) e teto de listagem.
type Arg = { where: Record<string, unknown>; take?: number };
function fonteCom(
  opcoes: {
    consolidacoes?: Record<string, unknown>[];
    folhaAtiva?: boolean;
    onWhere?: (where: Record<string, unknown>) => void;
    onTake?: (take: number | undefined) => void;
  } = {},
) {
  const consolidacoes = opcoes.consolidacoes ?? [];
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          consolidacaoVinculo: {
            findMany: (args: Arg) => {
              opcoes.onWhere?.(args.where);
              opcoes.onTake?.(args.take);
              return Promise.resolve(consolidacoes);
            },
          },
        }),
      ),
  };
  const modulos = {
    estaAtivo: () => Promise.resolve(opcoes.folhaAtiva ?? true),
  };
  return new FonteTetoHe(tenant as never, modulos as never);
}

const CONSOLIDACAO = {
  vinculoId: 'v1',
  empresaClienteId: 'emp1',
  competencia: { ano: 2026, mes: 4 },
  vinculo: { pessoaId: 'pes1', pessoa: { nome: 'Jose da Silva' } },
};

describe('FonteTetoHe', () => {
  it('mapeia vinculo e competencia na chave, pessoa, empresa e titulo com nome', async () => {
    const coleta = await fonteCom({ consolidacoes: [CONSOLIDACAO] }).coletar(
      'esc1',
    );
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toHaveLength(1);
    expect(coleta.candidatos[0]).toMatchObject({
      chave: 'TETOHE:v1:2026-04',
      empresaClienteId: 'emp1',
      pessoaId: 'pes1',
      vinculoId: 'v1',
      titulo: 'Horas extras acima do teto 04/2026 - Jose da Silva',
    });
  });

  it('busca so consolidacao de competencia ABERTA ou CONSOLIDADA com excedente acima de zero', async () => {
    let where: Record<string, unknown> = {};
    await fonteCom({
      onWhere: (w) => {
        where = w;
      },
    }).coletar('esc1');
    expect(where).toMatchObject({
      escritorioId: 'esc1',
      competencia: { estado: { in: ['ABERTA', 'CONSOLIDADA'] } },
      dados: { path: ['minutosHeAcimaDoTeto'], gt: 0 },
    });
  });

  it('com o FOLHA desligado nao consulta nada', async () => {
    let consultou = false;
    const coleta = await fonteCom({
      folhaAtiva: false,
      onWhere: () => {
        consultou = true;
      },
    }).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
    expect(consultou).toBe(false);
  });

  it('excedente zerado nao vira pendencia: sem linhas, sem candidatos', async () => {
    const coleta = await fonteCom({ consolidacoes: [] }).coletar('esc1');
    expect(coleta).toEqual({ candidatos: [], completa: true });
  });

  it('venceEm e fim da competencia + 5 dias', async () => {
    const coleta = await fonteCom({
      consolidacoes: [{ ...CONSOLIDACAO, competencia: { ano: 2099, mes: 4 } }],
    }).coletar('esc1');
    expect(coleta.candidatos[0].venceEm).toBe('2099-05-05');
  });

  it('competencia antiga nao sugere prazo no passado: clamp no hoje', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const coleta = await fonteCom({
      consolidacoes: [{ ...CONSOLIDACAO, competencia: { ano: 2020, mes: 1 } }],
    }).coletar('esc1');
    expect(coleta.candidatos[0].venceEm).toBe(hoje);
  });

  it('nome que nao veio da leitura da pessoa deixa o titulo sem nome', async () => {
    const coleta = await fonteCom({
      consolidacoes: [
        { ...CONSOLIDACAO, vinculo: { pessoaId: 'pes1', pessoa: null } },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos[0].titulo).toBe(
      'Horas extras acima do teto 04/2026',
    );
  });

  it('consolidacoes alem do limite tornam a coleta incompleta', async () => {
    const duzentosUm = Array.from({ length: 201 }, (_, i) => ({
      ...CONSOLIDACAO,
      vinculoId: `v${i}`,
    }));
    let take: number | undefined;
    const coleta = await fonteCom({
      consolidacoes: duzentosUm,
      onTake: (t) => {
        take = t;
      },
    }).coletar('esc1');
    expect(take).toBe(201);
    expect(coleta.completa).toBe(false);
    expect(coleta.candidatos).toHaveLength(200);
  });
});
