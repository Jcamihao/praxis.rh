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
    verbas: {
      codigo: string;
      evento: string;
      valor: number;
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
): VerbaExportavel {
  return { codigo, evento, valor, tratamento };
}

function linha(
  vinculoId: string,
  pessoaId: string,
  liquido: number,
  verbas: VerbaExportavel[],
): LinhaExportavel {
  return {
    vinculoId,
    pessoaId,
    liquido,
    baseInss: 500_000,
    baseIrrf: 500_000,
    baseFgts: 500_000,
    verbas,
  };
}

const SIMPLES: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha('vin-1', 'pes-1', 449_849, [
      verba('SALARIO_BASE', 'PROVENTO', 500_000, REMUNERATORIA),
      verba('INSS', 'DEDUCAO', 50_151, SEM),
    ]),
  ],
};

const COM_DEDUCOES: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha('vin-2', 'pes-2', 200_000, [
      verba('SALARIO_BASE', 'PROVENTO', 300_000, REMUNERATORIA),
      verba('ADIANTAMENTO', 'DEDUCAO', 50_000, SEM),
      verba('INSS', 'DEDUCAO', 30_000, SEM),
      verba('VT', 'DEDUCAO', 20_000, SEM),
    ]),
    linha('vin-1', 'pes-1', 400_000, [
      verba('SALARIO_BASE', 'PROVENTO', 500_000, REMUNERATORIA),
      verba('INSS', 'DEDUCAO', 100_000, SEM),
    ]),
  ],
};

const NEGATIVO: CompetenciaExportavel = {
  empresa: EMPRESA,
  competencia: '2026-03',
  fechadaEm: '2026-04-05T12:00:00.000Z',
  linhas: [
    linha('vin-3', 'pes-3', -50_000, [
      verba('SALARIO_BASE', 'PROVENTO', 100_000, REMUNERATORIA),
      verba('ADIANTAMENTO', 'DEDUCAO', 150_000, SEM),
    ]),
  ],
};

describe('montarExportacao: JSON canonico', () => {
  it('versao 1, empresa, competencia e fechadaEm na ordem fixa', () => {
    const { json } = montarExportacao(SIMPLES);
    const obj = lerJson(json);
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
    const { json } = montarExportacao(SIMPLES);
    expect(json.split('\n')[1]).toBe('  "versao": 1,');
  });

  it('cada linha tem vinculoId, pessoaId, verbas, bases e liquido nessa ordem', () => {
    const obj = lerJson(montarExportacao(SIMPLES).json);
    expect(Object.keys(obj.linhas[0])).toEqual([
      'vinculoId',
      'pessoaId',
      'verbas',
      'bases',
      'liquido',
    ]);
    expect(obj.linhas[0].bases).toEqual({
      inss: 500_000,
      irrf: 500_000,
      fgts: 500_000,
    });
  });

  it('cada verba tem codigo, evento, tratamento (chaves fixas) e valor inteiro', () => {
    const obj = lerJson(montarExportacao(SIMPLES).json);
    const salario = obj.linhas[0].verbas[1];
    expect(Object.keys(salario)).toEqual([
      'codigo',
      'evento',
      'tratamento',
      'valor',
    ]);
    expect(Object.keys(salario.tratamento)).toEqual([
      'tributavelInss',
      'tributavelIrrf',
      'baseFgts',
      'indenizavel',
      'compensavel',
    ]);
    expect(salario.valor).toBe(500_000);
  });

  it('ordena linhas por vinculoId, independente da ordem de entrada', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    expect(obj.linhas.map((l: { vinculoId: string }) => l.vinculoId)).toEqual([
      'vin-1',
      'vin-2',
    ]);
  });

  it('ordena verbas por evento e codigo (mesma ordem do GET linhas)', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    const codigos = obj.linhas[1].verbas.map(
      (v: { codigo: string; evento: string }) => `${v.evento}:${v.codigo}`,
    );
    expect(codigos).toEqual([
      'DEDUCAO:ADIANTAMENTO',
      'DEDUCAO:INSS',
      'DEDUCAO:VT',
      'PROVENTO:SALARIO_BASE',
    ]);
  });

  it('totais somam proventos, deducoes e liquido em centavos', () => {
    const obj = lerJson(montarExportacao(COM_DEDUCOES).json);
    expect(obj.totais).toEqual({
      proventos: 800_000,
      deducoes: 200_000,
      liquido: 600_000,
    });
  });

  it('liquido negativo sai como negativo, sem arredondar', () => {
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
      ...obj.linhas.flatMap((l: { verbas: { valor: number }[] }) =>
        l.verbas.map((v) => v.valor),
      ),
      ...obj.linhas.map((l: { liquido: number }) => l.liquido),
      ...obj.linhas.flatMap((l: { bases: Record<string, number> }) =>
        Object.values(l.bases),
      ),
      ...Object.values(obj.totais),
    ];
    for (const valor of valores) expect(Number.isSafeInteger(valor)).toBe(true);
    const linhasTexto = JSON.stringify(obj.linhas);
    expect(linhasTexto).not.toMatch(/\d\.\d/);
  });

  it('sem nome, CPF, e-mail, telefone ou dado bancario de pessoa (so ids)', () => {
    const { json, csv } = montarExportacao(COM_DEDUCOES);
    const obj = lerJson(json);
    expect(Object.keys(obj.linhas[0])).not.toEqual(
      expect.arrayContaining(['nome', 'cpf', 'email', 'telefone', 'banco']),
    );
    expect(JSON.stringify(obj.linhas)).not.toMatch(
      /"(nome|cpf|email|telefone|banco|agencia|conta|pix)"/i,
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
    const { csv } = montarExportacao(SIMPLES);
    expect(csv).toBe(
      BOM +
        CABECALHO +
        '\r\n' +
        'emp-1,2026-03,vin-1,INSS,DEDUCAO,50151,\r\n' +
        'emp-1,2026-03,vin-1,SALARIO_BASE,PROVENTO,500000,inss\r\n',
    );
  });

  it('golden de competencia com deducoes: mesma ordem do JSON', () => {
    const { csv } = montarExportacao(COM_DEDUCOES);
    expect(csv).toBe(
      BOM +
        CABECALHO +
        '\r\n' +
        'emp-1,2026-03,vin-1,INSS,DEDUCAO,100000,\r\n' +
        'emp-1,2026-03,vin-1,SALARIO_BASE,PROVENTO,500000,inss\r\n' +
        'emp-1,2026-03,vin-2,ADIANTAMENTO,DEDUCAO,50000,\r\n' +
        'emp-1,2026-03,vin-2,INSS,DEDUCAO,30000,\r\n' +
        'emp-1,2026-03,vin-2,VT,DEDUCAO,20000,\r\n' +
        'emp-1,2026-03,vin-2,SALARIO_BASE,PROVENTO,300000,inss\r\n',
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
        .reduce((total, c) => total + Number(c[5]), 0);
    const totais = lerJson(json).totais;
    expect(soma('PROVENTO')).toBe(totais.proventos);
    expect(soma('DEDUCAO')).toBe(totais.deducoes);
  });

  it('competencia sem linhas: so cabecalho', () => {
    expect(montarExportacao({ ...SIMPLES, linhas: [] }).csv).toBe(
      BOM + CABECALHO + '\r\n',
    );
  });

  it('liquido negativo nao aparece no CSV (ele so existe no JSON); verbas continuam positivas', () => {
    const { csv } = montarExportacao(NEGATIVO);
    expect(csv).toContain('vin-3,SALARIO_BASE,PROVENTO,100000,inss');
    expect(csv).toContain('vin-3,ADIANTAMENTO,DEDUCAO,150000,');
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

  it('FGTS quando so tem base FGTS (decimo 1a parcela, aviso indenizado sem INSS)', () => {
    expect(baseDaVerba(SO_FGTS)).toBe('fgts');
  });

  it('vazio quando a verba nao tem incidencia (INSS, IRRF, VT, ADIANTAMENTO)', () => {
    expect(baseDaVerba(SEM)).toBe('');
  });
});
