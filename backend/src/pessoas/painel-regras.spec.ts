import {
  agruparAreas,
  contadores,
  filtrarPainel,
  LinhaPainel,
  situacaoDaLinha,
} from './painel-regras';

const base = (over: Partial<LinhaPainel>): LinhaPainel => ({
  vinculoId: 'v-1',
  pessoaId: 'p-1',
  nome: 'Ana Souza',
  cargo: 'Analista',
  area: null,
  dataAdmissao: '2026-01-05',
  gestor: null,
  situacaoDia: 'PRESENTE',
  entrada: '08:00',
  atrasoMin: 0,
  saldoFeriasDias: 10,
  bancoHorasMin: 30,
  ...over,
});

const ligadoTudo = { ponto: true, ferias: true };
const semModulos = { ponto: false, ferias: false };

describe('situacaoDaLinha', () => {
  it('dia nao util (NAO_UTIL) nao vira ausente: fica null', () => {
    expect(situacaoDaLinha('NAO_UTIL')).toBeNull();
    expect(situacaoDaLinha(null)).toBeNull();
  });

  it('mantem as situacoes de dia de trabalho', () => {
    expect(situacaoDaLinha('AUSENTE')).toBe('AUSENTE');
    expect(situacaoDaLinha('EM_FERIAS')).toBe('EM_FERIAS');
  });
});

describe('contadores', () => {
  const linhas = [
    base({ vinculoId: 'a', situacaoDia: 'PRESENTE' }),
    base({ vinculoId: 'b', situacaoDia: 'ATRASADO', atrasoMin: 15 }),
    base({ vinculoId: 'c', situacaoDia: 'AUSENTE', entrada: null }),
    base({ vinculoId: 'd', situacaoDia: 'EM_FERIAS', entrada: null }),
    base({ vinculoId: 'e', situacaoDia: null, entrada: null }),
  ];

  it('conta todos os ativos, presentes = PRESENTE + ATRASADO, e separa atrasados/ausentes/ferias', () => {
    expect(contadores(linhas, ligadoTudo)).toEqual({
      todos: 5,
      naEmpresa: 2,
      atrasados: 1,
      ausentes: 1,
      emFerias: 1,
    });
  });

  it('modulo desligado vira null (nao zero)', () => {
    expect(contadores(linhas, semModulos)).toEqual({
      todos: 5,
      naEmpresa: null,
      atrasados: null,
      ausentes: null,
      emFerias: null,
    });
  });

  it('ponto ligado e ferias desligadas: so emFerias fica null', () => {
    const c = contadores(linhas, { ponto: true, ferias: false });
    expect(c.emFerias).toBeNull();
    expect(c.naEmpresa).toBe(2);
  });
});

describe('filtrarPainel', () => {
  const linhas = [
    base({ vinculoId: 'a', nome: 'João Álvaro', situacaoDia: 'PRESENTE' }),
    base({
      vinculoId: 'b',
      nome: 'Maria Lopes',
      situacaoDia: 'ATRASADO',
      cargo: 'Contadora',
    }),
    base({
      vinculoId: 'f3a9-c0de',
      nome: 'Pedro Dias',
      situacaoDia: 'AUSENTE',
      entrada: null,
    }),
  ];

  it('NA_EMPRESA = presentes + atrasados (sem o ausente)', () => {
    const nomes = filtrarPainel(linhas, 'NA_EMPRESA', '').map(
      (l) => l.vinculoId,
    );
    expect(nomes).toEqual(['a', 'b']);
  });

  it('ATRASADO e AUSENTE filtram pela situacao exata', () => {
    expect(
      filtrarPainel(linhas, 'ATRASADO', '').map((l) => l.vinculoId),
    ).toEqual(['b']);
    expect(
      filtrarPainel(linhas, 'AUSENTE', '').map((l) => l.vinculoId),
    ).toEqual(['f3a9-c0de']);
  });

  it('busca por nome sem acento e sem caixa', () => {
    expect(
      filtrarPainel(linhas, 'TODOS', 'joao alvaro').map((l) => l.vinculoId),
    ).toEqual(['a']);
    expect(
      filtrarPainel(linhas, 'TODOS', 'LOPES').map((l) => l.vinculoId),
    ).toEqual(['b']);
  });

  it('busca por cargo e por id do vinculo', () => {
    expect(
      filtrarPainel(linhas, 'TODOS', 'contadora').map((l) => l.vinculoId),
    ).toEqual(['b']);
    expect(
      filtrarPainel(linhas, 'TODOS', 'F3A9').map((l) => l.vinculoId),
    ).toEqual(['f3a9-c0de']);
  });

  it('termo vazio ou so espacos acha tudo', () => {
    expect(filtrarPainel(linhas, 'TODOS', '   ')).toHaveLength(3);
  });
});

describe('agruparAreas', () => {
  it('areas em ordem alfabetica, "sem area" (nula) por ultimo, itens por nome', () => {
    const linhas = [
      base({ vinculoId: '1', nome: 'Zeca', area: 'Fiscal' }),
      base({ vinculoId: '2', nome: 'Bia', area: null }),
      base({ vinculoId: '3', nome: 'Ana', area: 'Contabil' }),
      base({ vinculoId: '4', nome: 'Caio', area: 'Fiscal' }),
      base({ vinculoId: '5', nome: 'Abel', area: 'Contabil' }),
    ];
    const areas = agruparAreas(linhas, ligadoTudo);
    expect(areas.map((a) => a.area)).toEqual(['Contabil', 'Fiscal', null]);
    expect(areas[0].itens.map((i) => i.nome)).toEqual(['Abel', 'Ana']);
    expect(areas[1].itens.map((i) => i.nome)).toEqual(['Caio', 'Zeca']);
    expect(areas[2].total).toBe(1);
  });

  it('total e presentes por area; presentes null com ponto desligado', () => {
    const linhas = [
      base({ vinculoId: '1', area: 'X', situacaoDia: 'PRESENTE' }),
      base({
        vinculoId: '2',
        area: 'X',
        situacaoDia: 'AUSENTE',
        entrada: null,
      }),
    ];
    const comPonto = agruparAreas(linhas, ligadoTudo)[0];
    expect(comPonto).toMatchObject({ total: 2, naEmpresa: 1 });
    expect(agruparAreas(linhas, semModulos)[0].naEmpresa).toBeNull();
  });

  it('sem linhas, sem areas', () => {
    expect(agruparAreas([], ligadoTudo)).toEqual([]);
  });
});
