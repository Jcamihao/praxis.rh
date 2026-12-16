import { HoleriteInvalidoError } from './pdf/holerite-validacao';
import { validarHolerite } from './pdf/holerite-validacao';
import { EntradaHolerite, montarHolerite } from './holerite-mapa';

const base: EntradaHolerite = {
  competencia: { ano: 2026, mes: 3 },
  estado: 'FECHADA',
  empresa: { nome: 'Empresa Teste', cnpj: '11.222.333/0001-83' },
  empregado: {
    nome: 'Trabalhador Teste',
    cpfMascarado: '***.456.789-**',
    cargo: 'Auxiliar',
  },
  liquido: 500000,
  bases: { inss: 500000, irrf: 500000, fgts: 500000 },
  verbas: [{ codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 500000 }],
};

describe('montarHolerite', () => {
  it('caso simples: so proventos, liquido igual ao salario, valida', () => {
    const h = montarHolerite(base);
    expect(h).toEqual({
      competencia: '2026-03',
      empresa: { nome: 'Empresa Teste', cnpj: '11.222.333/0001-83' },
      empregado: {
        nome: 'Trabalhador Teste',
        cpfMascarado: '***.456.789-**',
        cargo: 'Auxiliar',
      },
      verbas: [
        {
          codigo: 'SAL_BASE',
          descricao: 'Salário base',
          evento: 'PROVENTO',
          valor: 500000,
          origens: [],
        },
      ],
      resumo: { proventos: 500000, deducoes: 0, liquido: 500000 },
      bases: { inss: 500000, irrf: 500000, fgts: 500000 },
      mensagem: 'Holerite da competência fechada.',
    });
    expect(() => validarHolerite(h)).not.toThrow();
  });

  it('com deducoes: proventos antes das deducoes, cada grupo por codigo, resumo bate', () => {
    const h = montarHolerite({
      ...base,
      liquido: 485000,
      verbas: [
        { codigo: 'INSS', evento: 'DEDUCAO', valor: 55000 },
        { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 500000 },
        { codigo: 'IRRF', evento: 'DEDUCAO', valor: 10000 },
        { codigo: 'HE50', evento: 'PROVENTO', valor: 50000 },
      ],
    });
    expect(h.verbas.map((v) => [v.evento, v.codigo])).toEqual([
      ['PROVENTO', 'HE50'],
      ['PROVENTO', 'SAL_BASE'],
      ['DEDUCAO', 'INSS'],
      ['DEDUCAO', 'IRRF'],
    ]);
    expect(h.resumo).toEqual({
      proventos: 550000,
      deducoes: 65000,
      liquido: 485000,
    });
    expect(() => validarHolerite(h)).not.toThrow();
  });

  it('liquido negativo continua representavel e vai como liquido gravado', () => {
    const h = montarHolerite({
      ...base,
      estado: 'CALCULADA',
      liquido: -5000,
      verbas: [
        { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 10000 },
        { codigo: 'PENSAO', evento: 'DEDUCAO', valor: 15000 },
      ],
    });
    expect(h.resumo).toEqual({
      proventos: 10000,
      deducoes: 15000,
      liquido: -5000,
    });
    expect(() => validarHolerite(h)).not.toThrow();
  });

  it('evento que nao seja PROVENTO ou DEDUCAO (informativa) fica fora de verbas e do resumo', () => {
    const h = montarHolerite({
      ...base,
      verbas: [
        { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 500000 },
        { codigo: 'FGTS_INFO', evento: 'INFORMATIVA', valor: 40000 },
      ],
    });
    expect(h.verbas.map((v) => v.codigo)).toEqual(['SAL_BASE']);
    expect(h.resumo.proventos).toBe(500000);
  });

  it('resumo.liquido e o gravado na linha, nao recalculado das verbas', () => {
    const h = montarHolerite({ ...base, liquido: 484000 });
    expect(h.resumo.liquido).toBe(484000);
    expect(h.resumo.proventos - h.resumo.deducoes).toBe(500000);
    expect(() => validarHolerite(h)).toThrow(HoleriteInvalidoError);
  });

  it('mensagem: fechada e previa com texto fixo', () => {
    expect(montarHolerite(base).mensagem).toBe(
      'Holerite da competência fechada.',
    );
    expect(montarHolerite({ ...base, estado: 'CALCULADA' }).mensagem).toBe(
      'PRÉVIA: competência ainda não fechada; valores podem mudar.',
    );
  });

  it('ordem das verbas nao depende da ordem de entrada', () => {
    const embaralhada = [
      ...base.verbas,
      { codigo: 'INSS', evento: 'DEDUCAO', valor: 1 },
    ];
    const a = montarHolerite({ ...base, verbas: embaralhada });
    const b = montarHolerite({ ...base, verbas: [...embaralhada].reverse() });
    expect(b.verbas).toEqual(a.verbas);
  });

  it('codigo de verba sem rotulo e recusado como holerite invalido', () => {
    expect(() =>
      montarHolerite({
        ...base,
        verbas: [{ codigo: 'NAO_EXISTE', evento: 'PROVENTO', valor: 1 }],
      }),
    ).toThrow(HoleriteInvalidoError);
  });

  it('competencia com mes de um digito sai AAAA-MM', () => {
    expect(
      montarHolerite({ ...base, competencia: { ano: 2027, mes: 1 } })
        .competencia,
    ).toBe('2027-01');
  });
});

describe('origens por verba', () => {
  it('origens vao para o holerite; ausente ou NULL vira lista vazia', () => {
    const origem = [
      { tipo: 'PONTO_DIA' as const, vinculoId: 'v1', dia: '2026-03-02' },
    ];
    const holerite = montarHolerite({
      ...base,
      liquido: 500101,
      verbas: [
        { codigo: 'HE50', evento: 'PROVENTO', valor: 100, origens: origem },
        {
          codigo: 'SALARIO_BASE',
          evento: 'PROVENTO',
          valor: 500000,
          origens: null,
        },
        { codigo: 'FERIAS', evento: 'PROVENTO', valor: 1 },
      ],
    });
    expect(holerite.verbas.find((v) => v.codigo === 'HE50')?.origens).toEqual(
      origem,
    );
    expect(
      holerite.verbas.find((v) => v.codigo === 'SAL_BASE')?.origens,
    ).toEqual([]);
    expect(holerite.verbas.find((v) => v.codigo === 'FERIAS')?.origens).toEqual(
      [],
    );
    expect(() => validarHolerite(holerite)).not.toThrow();
  });
});
