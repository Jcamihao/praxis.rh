import { calcularDeducoes, comporLinha } from './deducoes';
import { snapshotZerado, type SnapshotConsolidado } from './entrada';
import { calcularProventos, type EntradaLinha } from './motor';

const diasUteis = [
  2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 30,
  31,
].map((dia) => `2026-03-${String(dia).padStart(2, '0')}`);

function entrada(valor = 500_000): EntradaLinha {
  const consolidado = {
    ...snapshotZerado('vinculo'),
    ferias: null,
    afastamentos: [],
  } satisfies SnapshotConsolidado;
  return {
    competencia: { ano: 2026, mes: 3 },
    calendario: {
      diasUteisDaCompetencia: diasUteis,
      admissao: '2026-01-01',
      desligamento: null,
    },
    consolidado: { ...consolidado, diasUteisMes: diasUteis.length },
    salarioVigente: [
      { valor, desde: '2026-01-01', ate: null, diasComVigor: diasUteis.length },
    ],
    mestre: {
      minutosMensais: 13_200,
      adicionalHe50Bps: 5_000,
      adicionalHe100Bps: 10_000,
      adicionalNoturnoBps: 2_000,
      horaNoturnaMinutos: 53,
      insalubridadeBps: null,
      periculosidadeBps: null,
      vtValorCentavos: null,
      beneficioValorCentavos: null,
      pencao: null,
    },
    tabelas: {
      inss: {
        de: '2026-01-01',
        ate: '2026-12-31',
        teto: 800_000,
        faixas: [{ ate: null, aliquotaBps: 1_000, deducao: 0 }],
      },
      irrf: {
        de: '2026-01-01',
        ate: '2026-12-31',
        faixas: [{ ate: null, aliquotaBps: 2_000, deducao: 0 }],
        deducaoPorDependente: 20_000,
        descontoSimplificado: 40_000,
        redutor: null,
      },
      salarioMinimo: 162_100,
      salarioFamilia: { teto: 198_038, valor: 6_754 },
    },
    convenio: null,
    adiantamentosCentavos: 0,
    dependentes: [],
  };
}

const deducao = (codigo: string, valor: number) => ({
  codigo,
  evento: 'DEDUCAO',
  valor,
});

it('desconta uma falta e seu reflexo de DSR a partir da mesma fração salarial', () => {
  const e = entrada();
  e.consolidado.faltasInjustificadas = 1;
  const linha = comporLinha(e);
  expect(linha.verbas).toEqual(
    expect.arrayContaining([
      deducao('FALTA', 22_727),
      deducao('DSR_FALTA', 4_545),
    ]),
  );
  expect(linha).toMatchObject({
    baseInss: 472_728,
    baseIrrf: 472_728,
    baseFgts: 472_728,
  });
});

it('limita VT a 6% e suspende o benefício e VT nos dias de falta injustificada', () => {
  const e = entrada();
  e.consolidado.faltasInjustificadas = 4;
  e.consolidado.faltasComAtestado = 1;
  e.mestre.vtValorCentavos = 100_000;
  e.mestre.beneficioValorCentavos = 22_000;
  const verbas = calcularDeducoes(calcularProventos(e), e);
  expect(verbas).toEqual(
    expect.arrayContaining([
      deducao('VT', 24_545),
      deducao('BENEFICIO', 18_000),
    ]),
  );
});

it('respeita o valor do VT quando ele é menor que 6% do salário-base', () => {
  const e = entrada();
  e.mestre.vtValorCentavos = 14_000;
  expect(comporLinha(e).verbas).toContainEqual(deducao('VT', 14_000));
});

it('calcula INSS, aplica dedução maior por dependentes e abate adiantamento só do líquido', () => {
  const e = entrada();
  e.dependentes = [{ tipo: 'IRRF' }, { tipo: 'IRRF' }];
  const antes = comporLinha(e);
  e.adiantamentosCentavos = 250_000;
  const depois = comporLinha(e);
  expect(depois).toMatchObject({
    baseInss: 500_000,
    baseIrrf: 500_000,
    baseFgts: 500_000,
    proventos: 500_000,
    deducoes: 382_000,
    liquido: 118_000,
  });
  expect(depois.verbas).toEqual(
    expect.arrayContaining([
      deducao('INSS', 50_000),
      deducao('IRRF', 82_000),
      deducao('ADIANTAMENTO', 250_000),
    ]),
  );
  expect(depois.liquido).toBe(antes.liquido - 250_000);
});

it('aplica o redutor de IRRF ao rendimento tributável e limita o INSS pelo teto', () => {
  const e = entrada(600_000);
  e.tabelas.inss.teto = 500_000;
  e.tabelas.irrf.redutor = {
    zeraAteRendimento: 500_000,
    limiteCredito: 30_000,
    corteRendimento: 735_000,
    constante: 120_000,
    fatorPorMilhao: 150_000,
  };
  expect(comporLinha(e).verbas).toEqual(
    expect.arrayContaining([deducao('INSS', 50_000), deducao('IRRF', 80_000)]),
  );
});

it('produz salário-família fora das bases no teto e exclui acima dele', () => {
  const e = entrada(198_038);
  e.dependentes = [
    { tipo: 'IRRF' },
    { tipo: 'SALARIO_FAMILIA' },
    { tipo: 'SALARIO_FAMILIA' },
  ];
  const linha = comporLinha(e);
  expect(linha.verbas).toContainEqual({
    codigo: 'SALARIO_FAMILIA',
    evento: 'PROVENTO',
    valor: 13_508,
  });
  expect(linha).toMatchObject({
    baseInss: 198_038,
    baseIrrf: 198_038,
    baseFgts: 198_038,
    proventos: 211_546,
  });
  e.salarioVigente[0].valor++;
  expect(
    comporLinha(e).verbas.some(({ codigo }) => codigo === 'SALARIO_FAMILIA'),
  ).toBe(false);
});

it('usa o salário nominal nas faltas de um vínculo parcial', () => {
  const e = entrada();
  e.calendario.admissao = '2026-03-16';
  e.salarioVigente[0].desde = '2026-03-16';
  e.salarioVigente[0].diasComVigor = 12;
  e.consolidado.faltasInjustificadas = 1;
  expect(comporLinha(e).verbas).toContainEqual(deducao('FALTA', 22_727));

  e.consolidado.faltasInjustificadas = 13;
  expect(() => comporLinha(e)).toThrow('faltas excedem dias uteis do vinculo');
});

it('rejeita adiantamento fracionário e valores fora da faixa segura', () => {
  const e = entrada();
  e.adiantamentosCentavos = 1.01;
  expect(() => comporLinha(e)).toThrow('adiantamento invalido');
  e.adiantamentosCentavos = Number.MAX_SAFE_INTEGER + 1;
  expect(() => comporLinha(e)).toThrow('adiantamento invalido');
});

it('desconta pensão fixa e a abate da base do IRRF', () => {
  const e = entrada();
  e.mestre.pencao = { tipo: 'FIXO', valorCentavos: 50_000 };
  expect(comporLinha(e).verbas).toEqual(
    expect.arrayContaining([
      deducao('PENSAO', 50_000),
      deducao('IRRF', 80_000),
    ]),
  );
});

it('calcula pensão percentual sobre a base do INSS menos o INSS, com dependentes no IRRF', () => {
  const e = entrada();
  e.dependentes = [{ tipo: 'IRRF' }, { tipo: 'IRRF' }];
  e.mestre.pencao = { tipo: 'PERCENTUAL', percentualBps: 1_000 };
  expect(comporLinha(e).verbas).toEqual(
    expect.arrayContaining([
      deducao('PENSAO', 45_000),
      deducao('IRRF', 73_000),
    ]),
  );
});

it('pensão que consome toda a base zera o IRRF sem gerar aviso', () => {
  const e = entrada();
  e.mestre.pencao = { tipo: 'FIXO', valorCentavos: 450_000 };
  const linha = comporLinha(e);
  expect(linha.verbas.some(({ codigo }) => codigo === 'IRRF')).toBe(false);
  expect(linha).toMatchObject({ liquido: 0, avisos: [] });
});

it('devolve líquido negativo com aviso quando o adiantamento passa do líquido', () => {
  const e = entrada();
  e.adiantamentosCentavos = 600_000;
  expect(comporLinha(e)).toMatchObject({
    liquido: -240_000,
    avisos: ['liquido negativo'],
  });
});

it('bloqueia falta em mês com reajuste sem as datas das faltas', () => {
  const e = entrada();
  e.salarioVigente = [
    {
      valor: 500_000,
      desde: '2026-01-01',
      ate: '2026-03-15',
      diasComVigor: 10,
    },
    { valor: 600_000, desde: '2026-03-16', ate: null, diasComVigor: 12 },
  ];
  e.consolidado.faltasInjustificadas = 1;
  expect(() => comporLinha(e)).toThrow(
    'falta em mes com reajuste exige as datas das faltas',
  );
});

it('aplica o teto de VT proporcional aos dias com benefício do vínculo parcial', () => {
  const e = entrada();
  e.calendario.admissao = '2026-03-16';
  e.salarioVigente[0].desde = '2026-03-16';
  e.salarioVigente[0].diasComVigor = 12;
  e.consolidado.faltasInjustificadas = 2;
  e.mestre.vtValorCentavos = 100_000;
  expect(comporLinha(e).verbas).toContainEqual(deducao('VT', 13_636));
});

it('rejeita VT que não é inteiro em centavos', () => {
  const e = entrada();
  e.mestre.vtValorCentavos = 1.5;
  expect(() => comporLinha(e)).toThrow('valor de vt invalido');
});

it('vínculo desligado no meio do mês: salário, VT e falta usam só os dias até o desligamento', () => {
  const e = entrada();
  e.calendario.desligamento = '2026-03-20';
  e.salarioVigente[0].diasComVigor = 15;
  e.consolidado.faltasInjustificadas = 1;
  e.mestre.vtValorCentavos = 100_000;
  const verbas = comporLinha(e).verbas;
  expect(verbas).toContainEqual({
    codigo: 'SALARIO_BASE',
    evento: 'PROVENTO',
    valor: 340_909,
  });
  expect(verbas).toContainEqual(deducao('FALTA', 22_727));
  expect(verbas).toContainEqual(deducao('VT', 19_091));
});

describe('falta que excede o salário', () => {
  it.each([19, 20, 21, 22])(
    'limita FALTA e DSR ao salário com %i faltas e avisa',
    (faltas) => {
      const e = entrada();
      e.consolidado.faltasInjustificadas = faltas;
      const linha = comporLinha(e);
      expect(linha.avisos).toContain('falta excede salario');
      expect(linha.baseInss).toBeGreaterThanOrEqual(0);
      expect(linha.baseIrrf).toBeGreaterThanOrEqual(0);
      expect(linha.baseFgts).toBeGreaterThanOrEqual(0);
    },
  );

  it('com 19 faltas de 22 corta o DSR no que sobra do salário', () => {
    const e = entrada();
    e.consolidado.faltasInjustificadas = 19;
    expect(comporLinha(e)).toMatchObject({
      baseInss: 0,
      baseIrrf: 0,
      baseFgts: 0,
      avisos: ['falta excede salario'],
    });
    expect(comporLinha(e).verbas).toEqual(
      expect.arrayContaining([
        deducao('FALTA', 431_818),
        deducao('DSR_FALTA', 68_182),
      ]),
    );
  });

  it('com 22 de 22 faltas desconta o salário inteiro e não gera DSR', () => {
    const e = entrada();
    e.consolidado.faltasInjustificadas = 22;
    const linha = comporLinha(e);
    expect(linha.verbas).toContainEqual(deducao('FALTA', 500_000));
    expect(linha.verbas.some(({ codigo }) => codigo === 'DSR_FALTA')).toBe(
      false,
    );
    expect(linha).toMatchObject({
      baseInss: 0,
      avisos: ['falta excede salario'],
    });
  });

  it('com 18 faltas não avisa', () => {
    const e = entrada();
    e.consolidado.faltasInjustificadas = 18;
    expect(comporLinha(e).avisos).toEqual([]);
  });

  it('no vínculo parcial com 10 faltas de 12 aplicáveis limita o DSR ao salário proporcional', () => {
    const e = entrada();
    e.calendario.admissao = '2026-03-16';
    e.salarioVigente[0].desde = '2026-03-16';
    e.salarioVigente[0].diasComVigor = 12;
    e.consolidado.faltasInjustificadas = 10;
    const linha = comporLinha(e);
    expect(linha.avisos).toContain('falta excede salario');
    expect(linha.verbas).toContainEqual(deducao('DSR_FALTA', 45_454));
    expect(linha.baseInss).toBeGreaterThanOrEqual(0);
  });
});

const semeado = (semente: bigint) => {
  let estado = semente;
  return (max: number): number => {
    estado = (estado * 1_103_515_245n + 12_345n) % 2_147_483_648n;
    return Number((estado >> 8n) % BigInt(max + 1));
  };
};

function cenarioAleatorio(sorteio: (max: number) => number): EntradaLinha {
  const e = entrada(100_000 + sorteio(900_000) * 10);
  e.consolidado.faltasInjustificadas = sorteio(diasUteis.length);
  e.mestre.vtValorCentavos = sorteio(200_000);
  e.mestre.beneficioValorCentavos = sorteio(50_000);
  e.dependentes = Array.from({ length: sorteio(3) }, () => ({
    tipo: 'IRRF' as const,
  }));
  e.mestre.pencao =
    sorteio(1) === 1
      ? { tipo: 'FIXO', valorCentavos: sorteio(300_000) }
      : { tipo: 'PERCENTUAL', percentualBps: 1 + sorteio(9_999) };
  e.adiantamentosCentavos = sorteio(400_000);
  return e;
}

const valorDe = (verbas: { codigo: string; valor: number }[], codigo: string) =>
  verbas.find((verba) => verba.codigo === codigo)?.valor ?? 0;

it('mantém invariantes de bases, VT, pensão e líquido em cenários gerados', () => {
  const sorteio = semeado(42n);
  for (let i = 0; i < 300; i++) {
    const e = cenarioAleatorio(sorteio);
    const linha = comporLinha(e);
    expect(linha.liquido).toBe(linha.proventos - linha.deducoes);
    expect(
      Math.min(linha.baseInss, linha.baseIrrf, linha.baseFgts),
    ).toBeGreaterThanOrEqual(0);
    expect(
      linha.verbas
        .filter(({ evento }) => evento === 'DEDUCAO')
        .every(({ valor }) => valor >= 0),
    ).toBe(true);
    const salario = valorDe(linha.verbas, 'SALARIO_BASE');
    expect(valorDe(linha.verbas, 'VT')).toBeLessThanOrEqual(
      Math.round(salario * 0.06),
    );
    const semPensao = comporLinha({
      ...e,
      mestre: { ...e.mestre, pencao: null },
    });
    expect(valorDe(linha.verbas, 'IRRF')).toBeLessThanOrEqual(
      valorDe(semPensao.verbas, 'IRRF'),
    );
    expect(comporLinha(e)).toEqual(linha);
  }
});

describe('descontos aprovados entram no liquido, sem mexer nas bases', () => {
  it('um desconto aprovado reduz o liquido e nao altera as bases', () => {
    const semDesconto = comporLinha(entrada());
    const comDesconto = comporLinha({
      ...entrada(),
      descontosAprovados: [{ tipo: 'UNIFORME', valor: 2_000 }],
    });
    expect(comDesconto.verbas).toContainEqual({
      codigo: 'DESCONTO_UNIFORME',
      evento: 'DEDUCAO',
      valor: 2_000,
    });
    expect(comDesconto.liquido).toBe(semDesconto.liquido - 2_000);
    expect(comDesconto.baseInss).toBe(semDesconto.baseInss);
    expect(comDesconto.baseIrrf).toBe(semDesconto.baseIrrf);
    expect(comDesconto.baseFgts).toBe(semDesconto.baseFgts);
    expect(comDesconto.avisos).toEqual(semDesconto.avisos);
  });

  it('acima de 30% do bruto: so o teto entra no liquido e sai aviso', () => {
    const semDesconto = comporLinha(entrada());
    const teto = Math.floor((semDesconto.proventos * 3000) / 10_000);
    const comDesconto = comporLinha({
      ...entrada(),
      descontosAprovados: [{ tipo: 'OUTROS', valor: 2_000_000_000 }],
    });
    const aplicado = comDesconto.verbas
      .filter((v) => v.codigo === 'DESCONTO_OUTROS')
      .reduce((total, v) => total + v.valor, 0);
    expect(aplicado).toBe(teto);
    expect(comDesconto.liquido).toBe(semDesconto.liquido - teto);
    expect(comDesconto.avisos).toContain(
      'descontos acima do limite do bruto: excedente nao aplicado',
    );
  });
});
