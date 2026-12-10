import {
  baseDaVerba,
  montarExportacao,
  type CompetenciaExportavel,
  type LinhaExportavel,
  type VerbaExportavel,
} from './exportacao-canonica';

type Canonico = {
  versao: number;
  empresa: { id: string; nome: string; cnpj: string };
  competencia: string;
  fechadaEm: string;
  linhas: {
    vinculoId: string;
    pessoaId: string;
    liquido: number;
    bases: Record<string, number>;
    avisos: string[];
    calculadaEm: string;
    verbas: {
      codigo: string;
      evento: string;
      valor: number;
      baseCalculo: number | null;
      tratamento: Record<string, boolean>;
    }[];
  }[];
  totais: { proventos: number; deducoes: number; liquido: number };
};

function lerJson(texto: string): Canonico {
  return JSON.parse(texto) as Canonico;
}

const BOM = String.fromCharCode(0xfeff);
const CABECALHO = 'empresa,competencia,vinculo,codigo,evento,valor,base';
const EMPRESA = { id: 'emp-1', nome: 'Praxis Ltda', cnpj: '11222333000181' };
const CALCULADA_EM = '2026-04-01T10:00:00.000Z';

const SEM = {
  tributavelInss: false,
  tributavelIrrf: false,
  baseFgts: false,
  indenizavel: false,
  compensavel: false,
};
const REMUNERATORIA = {
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
};
const SO_FGTS = { ...SEM, baseFgts: true };

function verba(
  codigo: string,
  evento: 'PROVENTO' | 'DEDUCAO',
  valor: number,
  tratamento = SEM,
  base: number | null = null,
): VerbaExportavel {
  return { codigo, evento, valor, base, tratamento };
}

function linha(
  vinculoId: string,
  pessoaId: string,
  liquido: number,
  verbas: VerbaExportavel[],
  avisos: string[] = [],
): LinhaExportavel {
  return {
    vinculoId,
    pessoaId,
    liquido,
    baseInss: 500_000,
    baseIrrf: 500_000,
    baseFgts: 500_000,
    avisos,
    calculadaEm: CALCULADA_EM,
    verbas,
  };
}

const SIMPLES: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha('vin-1', 'pes-1', 449_849, [
      verba('SALARIO_BASE', 'PROVENTO', 500_000, REMUNERATORIA, 500_000),
      verba('INSS', 'DEDUCAO', 50_151, SEM, 50_151),
    ]),
  ],
};

const COM_DEDUCOES: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha(
      'vin-2',
      'pes-2',
      200_000,
      [
        verba('SALARIO_BASE', 'PROVENTO', 300_000, REMUNERATORIA, 300_000),
        verba('ADIANTAMENTO', 'DEDUCAO', 50_000, SEM),
        verba('INSS', 'DEDUCAO', 30_000, SEM, 30_000),
        verba('VT', 'DEDUCAO', 20_000, SEM),
      ],
      ['falta excede salario'],
    ),
    linha('vin-1', 'pes-1', 400_000, [
      verba('SALARIO_BASE', 'PROVENTO', 500_000, REMUNERATORIA, 500_000),
      verba('INSS', 'DEDUCAO', 100_000, SEM, 100_000),
    ]),
  ],
};

const NEGATIVO: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha(
      'vin-3',
      'pes-3',
      -50_000,
      [
        verba('SALARIO_BASE', 'PROVENTO', 100_000, REMUNERATORIA, 100_000),
        verba('ADIANTAMENTO', 'DEDUCAO', 150_000, SEM),
      ],
      ['liquido negativo'],
    ),
  ],
};

describe('montarExportacao: JSON canonico', () => {
  it('chaves exatas em cada objeto (qualquer campo novo quebra este teste)', () => {
    const obj = lerJson(
      montarExportacao(COM_DEDUCOES).json,
    ) as unknown as Record<string, unknown>;
    const linhas = obj.linhas as Record<string, unknown>[];
    const verbas = linhas[0].verbas as Record<string, unknown>[];
    const chaves = (o: object) => Object.keys(o).sort();
    expect(chaves(obj)).toEqual([
      'competencia',
      'empresa',
      'fechadaEm',
      'linhas',
      'totais',
      'versao',
    ]);
    expect(chaves(obj.empresa as object)).toEqual(['cnpj', 'id', 'nome']);
    expect(chaves(linhas[0])).toEqual([
      'avisos',
      'bases',
      'calculadaEm',
      'liquido',
      'pessoaId',
      'verbas',
      'vinculoId',
    ]);
    expect(chaves(verbas[0])).toEqual([
      'baseCalculo',
      'codigo',
      'evento',
      'tratamento',
      'valor',
    ]);
    expect(chaves(verbas[0].tratamento as object)).toEqual([
      'baseFgts',
      'compensavel',
      'indenizavel',
      'tributavelInss',
      'tributavelIrrf',
    ]);
    expect(chaves(linhas[0].bases as object)).toEqual(['fgts', 'inss', 'irrf']);
    expect(chaves(obj.totais as object)).toEqual([
      'deducoes',
      'liquido',
      'proventos',
    ]);
  });

  it('versao 1, empresa, competencia e fechadaEm na ordem fixa', () => {
    const obj = lerJson(montarExportacao(SIMPLES).json);
    expect(Object.keys(obj)).toEqual([
      'versao',
      'empresa',
      'competencia',
      'fechadaEm',
      'linhas',
      'totais',
    ]);
    expect(obj.versao).toBe(1);
    expect(obj.empresa).toEqual(EMPRESA);
    expect(obj.competencia).toBe('2026-03');
    expect(obj.fechadaEm).toBe('2026-04-05T12:00:00.000Z');
  });

  it('usa 2 espacos de indentacao', () => {
    expect(montarExportacao(SIMPLES).json.split('\n')[1]).toBe(
      '  "versao": 1,',
    );
  });

  it('cada linha traz avisos e calculadaEm gravados, sem texto novo', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    expect(obj.linhas[1].avisos).toEqual(['falta excede salario']);
    expect(obj.linhas[1].calculadaEm).toBe(CALCULADA_EM);
    expect(obj.linhas[0].avisos).toEqual([]);
  });

  it('baseCalculo e o base gravado da verba; null quando nao gravado', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    const verbas = obj.linhas[1].verbas;
    expect(verbas.find((v) => v.codigo === 'SALARIO_BASE')?.baseCalculo).toBe(
      300_000,
    );
    expect(
      verbas.find((v) => v.codigo === 'ADIANTAMENTO')?.baseCalculo,
    ).toBeNull();
  });

  it('ordena verbas pelo rank do enum: PROVENTO antes de DEDUCAO, depois codigo (como o GET linhas)', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    const codigos = obj.linhas[1].verbas.map((v) => v.evento + ':' + v.codigo);
    expect(codigos).toEqual([
      'PROVENTO:SALARIO_BASE',
      'DEDUCAO:ADIANTAMENTO',
      'DEDUCAO:INSS',
      'DEDUCAO:VT',
    ]);
  });

  it('ordena linhas por vinculoId, independente da ordem de entrada', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    expect(obj.linhas.map((l) => l.vinculoId)).toEqual(['vin-1', 'vin-2']);
  });

  it('totais somam proventos, deducoes e liquido em centavos', () => {
    expect(lerJson(montarExportacao(COM_DEDUCOES).json).totais).toEqual({
      proventos: 800_000,
      deducoes: 200_000,
      liquido: 600_000,
    });
  });

  it('liquido negativo sai como negativo', () => {
    const obj = lerJson(montarExportacao(NEGATIVO).json);
    expect(obj.linhas[0].liquido).toBe(-50_000);
    expect(obj.totais).toEqual({
      proventos: 100_000,
      deducoes: 150_000,
      liquido: -50_000,
    });
  });

  it('valores monetarios sao inteiros em centavos, sem ponto decimal', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    const valores = [
      ...obj.linhas.flatMap((l) => l.verbas.map((v) => v.valor)),
      ...obj.linhas.map((l) => l.liquido),
      ...obj.linhas.flatMap((l) => Object.values(l.bases)),
      ...Object.values(obj.totais),
    ];
    for (const valor of valores) expect(Number.isSafeInteger(valor)).toBe(true);
  });

  it('sem nome, CPF, e-mail, telefone ou dado bancario de pessoa (so ids)', () => {
    const { json, csv } = montarExportacao(COM_DEDUCOES);
    expect(JSON.stringify(lerJson(json).linhas)).not.toMatch(
      /"(nome|cpf|email|telefone|banco|agencia|conta)"/i,
    );
    expect(csv).not.toMatch(/nome|cpf|email|telefone|banco/i);
  });

  it('determinismo: mesma entrada, mesmo texto', () => {
    expect(montarExportacao(COM_DEDUCOES)).toEqual(
      montarExportacao(COM_DEDUCOES),
    );
  });

  it('competencia sem linhas: totais zero e linhas vazias', () => {
    const obj = lerJson(montarExportacao({ ...SIMPLES, linhas: [] }).json);
    expect(obj.linhas).toEqual([]);
    expect(obj.totais).toEqual({ proventos: 0, deducoes: 0, liquido: 0 });
  });
});

describe('montarExportacao: CSV', () => {
  it('cabecalho fixo com BOM e CRLF; uma linha por verba', () => {
    expect(montarExportacao(SIMPLES).csv).toBe(
      BOM +
        CABECALHO +
        '\r\n' +
        'emp-1,2026-03,vin-1,SALARIO_BASE,PROVENTO,500000,inss\r\n' +
        'emp-1,2026-03,vin-1,INSS,DEDUCAO,50151,\r\n',
    );
  });

  it('golden de competencia com deducoes: mesma ordem do JSON', () => {
    expect(montarExportacao(COM_DEDUCOES).csv).toBe(
      BOM +
        CABECALHO +
        '\r\n' +
        'emp-1,2026-03,vin-1,SALARIO_BASE,PROVENTO,500000,inss\r\n' +
        'emp-1,2026-03,vin-1,INSS,DEDUCAO,100000,\r\n' +
        'emp-1,2026-03,vin-2,SALARIO_BASE,PROVENTO,300000,inss\r\n' +
        'emp-1,2026-03,vin-2,ADIANTAMENTO,DEDUCAO,50000,\r\n' +
        'emp-1,2026-03,vin-2,INSS,DEDUCAO,30000,\r\n' +
        'emp-1,2026-03,vin-2,VT,DEDUCAO,20000,\r\n',
    );
  });

  it('soma por evento no CSV bate com os totais do JSON', () => {
    const { csv, json } = montarExportacao(COM_DEDUCOES);
    const linhas = csv
      .slice(BOM.length + CABECALHO.length + 2)
      .split('\r\n')
      .filter(Boolean);
    const soma = (evento: string) =>
      linhas
        .map((l) => l.split(','))
        .filter((c) => c[4] === evento)
        .reduce((t, c) => t + Number(c[5]), 0);
    expect(soma('PROVENTO')).toBe(lerJson(json).totais.proventos);
    expect(soma('DEDUCAO')).toBe(lerJson(json).totais.deducoes);
  });

  it('competencia sem linhas: so cabecalho', () => {
    expect(montarExportacao({ ...SIMPLES, linhas: [] }).csv).toBe(
      BOM + CABECALHO + '\r\n',
    );
  });

  it('valor negativo sai cru no CSV, sem prefixo de neutralizacao', () => {
    const { csv } = montarExportacao(NEGATIVO);
    expect(csv).toContain('vin-3,SALARIO_BASE,PROVENTO,100000,inss');
    expect(csv).toContain('vin-3,ADIANTAMENTO,DEDUCAO,150000,');
    const comNegativo: CompetenciaExportavel = {
      ...SIMPLES,
      linhas: [linha('vin-1', 'pes-1', 0, [verba('X', 'DEDUCAO', -123)])],
    };
    expect(montarExportacao(comNegativo).csv).toContain(
      'emp-1,2026-03,vin-1,X,DEDUCAO,-123,\r\n',
    );
  });

  it('codigo com virgula e aspas sai entre aspas com aspas dobradas', () => {
    const suja: CompetenciaExportavel = {
      ...SIMPLES,
      linhas: [linha('vin-1', 'pes-1', 0, [verba('A,"B"', 'PROVENTO', 1)])],
    };
    expect(montarExportacao(suja).csv).toContain(
      'emp-1,2026-03,vin-1,"A,""B""",PROVENTO,1,\r\n',
    );
  });

  it('codigo que comeca com = e neutralizado contra injecao de formula', () => {
    const suja: CompetenciaExportavel = {
      ...SIMPLES,
      linhas: [
        linha('vin-1', 'pes-1', 0, [verba('=HYPERLINK("x")', 'PROVENTO', 1)]),
      ],
    };
    expect(montarExportacao(suja).csv).toContain(`,"'=HYPERLINK(""x"")",`);
  });
});

describe('baseDaVerba', () => {
  it('INSS quando a verba tributa INSS', () => {
    expect(baseDaVerba(REMUNERATORIA)).toBe('inss');
  });

  it('IRRF quando tributa so IRRF', () => {
    expect(baseDaVerba({ ...SEM, tributavelIrrf: true })).toBe('irrf');
  });

  it('FGTS quando so tem base FGTS', () => {
    expect(baseDaVerba(SO_FGTS)).toBe('fgts');
  });

  it('vazio quando a verba nao tem incidencia', () => {
    expect(baseDaVerba(SEM)).toBe('');
  });
});
