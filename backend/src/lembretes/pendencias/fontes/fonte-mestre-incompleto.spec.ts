import { hojeEmSaoPaulo, somarDias } from '../../../comum/datas';
import { FonteMestreIncompleto } from './fonte-mestre-incompleto';

// A fonte filtra no banco (vinculo ativo sem mestre, ou mestre sem vigencia aberta); o que ela
// recebe do findMany ela mapeia. Os testes controlam o findMany e conferem filtro, mapeamento,
// prazo (admissao + 5, clamp no passado) e teto de listagem.
type Arg = { where: Record<string, unknown>; take?: number };
function fonteCom(
  opcoes: {
    vinculos?: Record<string, unknown>[];
    folhaAtiva?: boolean;
    onWhere?: (where: Record<string, unknown>) => void;
    onTake?: (take: number | undefined) => void;
  } = {},
) {
  const vinculos = opcoes.vinculos ?? [];
  const tenant = {
    run: (_id: string, fn: (tx: Record<string, unknown>) => unknown) =>
      Promise.resolve(
        fn({
          vinculo: {
            findMany: (args: Arg) => {
              opcoes.onWhere?.(args.where);
              opcoes.onTake?.(args.take);
              return Promise.resolve(vinculos);
            },
          },
        }),
      ),
  };
  const modulos = {
    estaAtivo: () => Promise.resolve(opcoes.folhaAtiva ?? true),
  };
  return new FonteMestreIncompleto(tenant as never, modulos as never);
}

const VINCULO = {
  id: 'v1',
  empresaClienteId: 'emp1',
  pessoaId: 'pes1',
  dataAdmissao: new Date('2026-11-20T00:00:00Z'),
  pessoa: { nome: 'Jose da Silva' },
};

describe('FonteMestreIncompleto', () => {
  it('mapeia o vinculo com chave do vinculo, pessoa, empresa e titulo com nome', async () => {
    const coleta = await fonteCom({ vinculos: [VINCULO] }).coletar('esc1');
    expect(coleta.completa).toBe(true);
    expect(coleta.candidatos).toHaveLength(1);
    expect(coleta.candidatos[0]).toMatchObject({
      chave: 'v1',
      empresaClienteId: 'emp1',
      pessoaId: 'pes1',
      vinculoId: 'v1',
      titulo: 'Mestre de folha incompleto - Jose da Silva',
    });
  });

  it('busca so o que pode estar pendente: vinculo ativo sem mestre ou mestre sem salario aberto', async () => {
    let where: Record<string, unknown> = {};
    await fonteCom({
      onWhere: (w) => {
        where = w;
      },
    }).coletar('esc1');
    expect(where).toMatchObject({
      escritorioId: 'esc1',
      dataDesligamento: null,
      // vinculo sem mestre OU mestre sem nenhuma vigencia aberta (ate nulo).
      OR: [
        { mestreFolha: { is: null } },
        { mestreFolha: { salarios: { none: { ate: null } } } },
      ],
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

  it('venceEm e admissao + 5 dias, no dia civil UTC, qualquer que seja o instante do dia', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const admissao = somarDias(hoje, 3);
    const vinculos = ['T00:00:00Z', 'T12:00:00Z', 'T23:00:00Z'].map(
      (hora, i) => ({
        ...VINCULO,
        id: `v${i}`,
        dataAdmissao: new Date(`${admissao}${hora}`),
      }),
    );
    const coleta = await fonteCom({ vinculos }).coletar('esc1');
    expect(coleta.candidatos.map((c) => c.venceEm)).toEqual([
      somarDias(admissao, 5),
      somarDias(admissao, 5),
      somarDias(admissao, 5),
    ]);
  });

  it('admissao antiga nao sugere prazo no passado: clamp no hoje', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const coleta = await fonteCom({
      vinculos: [
        { ...VINCULO, dataAdmissao: new Date('2020-01-05T00:00:00Z') },
      ],
    }).coletar('esc1');
    expect(coleta.candidatos[0].venceEm).toBe(hoje);
  });

  it('nome que nao veio da leitura da pessoa deixa o titulo fixo, sem decifrar nada', async () => {
    const coleta = await fonteCom({
      vinculos: [{ ...VINCULO, pessoa: null }],
    }).coletar('esc1');
    expect(coleta.candidatos[0].titulo).toBe('Mestre de folha incompleto');
  });

  it('vinculos alem do limite tornam a coleta incompleta', async () => {
    const duzentosUm = Array.from({ length: 201 }, (_, i) => ({
      ...VINCULO,
      id: `v${i}`,
    }));
    let take: number | undefined;
    const coleta = await fonteCom({
      vinculos: duzentosUm,
      onTake: (t) => {
        take = t;
      },
    }).coletar('esc1');
    expect(take).toBe(201);
    expect(coleta.completa).toBe(false);
    expect(coleta.candidatos).toHaveLength(200);
  });
});
