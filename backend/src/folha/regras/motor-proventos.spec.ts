import { classificarHorasComConvencao } from './consolidacao-ponto';
import { calcularHorasExtras } from './horas-extras';
import {
  avisosProventos,
  calcularProventos,
  type EntradaProventos,
} from './motor';
import { registrarPendencias, snapshotZerado } from './entrada';

const diasUteisMar = Array.from(
  { length: 31 },
  (_, indice) => new Date(Date.UTC(2026, 2, indice + 1)),
)
  .filter((dia) => dia.getUTCDay() >= 1 && dia.getUTCDay() <= 5)
  .map((dia) => dia.toISOString().slice(0, 10));

function vigencia(
  valor: number,
  diasComVigor: number,
  desde = '2026-01-01',
  ate: string | null = null,
) {
  return { valor, diasComVigor, desde, ate };
}

const duasVigencias = () => [
  vigencia(300_000, 10, '2026-03-01', '2026-03-15'),
  vigencia(330_000, 12, '2026-03-16'),
];

function entrada(): EntradaProventos {
  return {
    competencia: { ano: 2026, mes: 3 },
    consolidado: { ...snapshotZerado('vinculo'), diasUteisMes: 22 },
    calendario: {
      admissao: '2026-01-01',
      desligamento: null,
      diasUteisDaCompetencia: diasUteisMar,
    },
    salarioVigente: [vigencia(500_000, 22)],
    mestre: {
      minutosMensais: 13_200,
      adicionalHe50Bps: 5_000,
      adicionalHe100Bps: 10_000,
      adicionalNoturnoBps: 2_000,
      horaNoturnaMinutos: 53,
      insalubridadeBps: null,
      periculosidadeBps: null,
    },
    tabelas: { salarioMinimo: 162_100 },
    convenio: null,
  };
}

const provento = (codigo: string, valor: number) => ({
  codigo,
  evento: 'PROVENTO',
  valor,
});

it('paga salário integral sem marcações quando a vigência cobre todos os dias úteis', () => {
  expect(calcularProventos(entrada())).toEqual([
    provento('SALARIO_BASE', 500_000),
  ]);
});

it('rateia 10 dias úteis a R$ 3.000 e 12 a R$ 3.300 e arredonda só a verba final', () => {
  const e = entrada();
  e.salarioVigente = duasVigencias();
  expect(calcularProventos(e)).toEqual([provento('SALARIO_BASE', 316_364)]);
});

it('mantém a proporção quando a vigência cobre parte do mês', () => {
  const e = entrada();
  e.calendario.admissao = '2026-03-17';
  e.salarioVigente = [vigencia(500_000, 11, e.calendario.admissao)];
  expect(calcularProventos(e)).toEqual([provento('SALARIO_BASE', 250_000)]);
});

it.each([
  [-1, 'dias de vigencia invalidos'],
  [23, 'dias de vigencia invalidos'],
  [0.5, 'dias de vigencia invalidos'],
])('rejeita dias inválidos na vigência (%s)', (diasComVigor, mensagem) => {
  const e = entrada();
  e.salarioVigente[0].diasComVigor = diasComVigor;
  expect(() => calcularProventos(e)).toThrow(mensagem);
});

it('bloqueia folha sem denominador de dias úteis ou sem salário', () => {
  const e = entrada();
  e.consolidado.diasUteisMes = 0;
  expect(() => calcularProventos(e)).toThrow(
    'dias uteis da competencia nao confirmados',
  );
  e.consolidado.diasUteisMes = 22;
  e.salarioVigente = [];
  expect(() => calcularProventos(e)).toThrow(
    'vinculo sem salario na competencia',
  );
});

it('preserva meio centavo de arredondamento após somar as vigências', () => {
  const e = entrada();
  e.consolidado.diasUteisMes = 2;
  e.calendario.diasUteisDaCompetencia = ['2026-03-02', '2026-03-03'];
  e.salarioVigente = [
    vigencia(100_001, 1, '2026-01-01', '2026-03-02'),
    vigencia(100_000, 1, '2026-03-03'),
  ];
  expect(calcularProventos(e)[0].valor).toBe(100_001);
});

it('calcula 800 minutos HE50 e HE100 com percentuais independentes', () => {
  const e = entrada();
  const consolidado = { minutosHe50: 800, minutosHe100: 800 };
  expect(calcularHorasExtras(consolidado, 500_000, e.mestre, {})).toEqual([
    provento('HE50', 45_455),
    provento('HE100', 60_606),
  ]);
  expect(
    calcularHorasExtras(consolidado, 500_000, e.mestre, {
      adicionalHe50Bps: 6_000,
      adicionalHe100Bps: 8_000,
    }),
  ).toEqual([provento('HE50', 48_485), provento('HE100', 60_606)]);
});

it.each(['minutosHe50', 'minutosHe100'] as const)(
  'monetiza %s sem bloqueio e mantém a guarda de centavos no estouro',
  (faixa) => {
    const e = entrada();
    e.consolidado[faixa] = 800;
    e.consolidado.horasTrabalhadasMinutos = 800;
    e.mestre.minutosMensais = 60;
    e.salarioVigente[0].valor = Number.MAX_SAFE_INTEGER;
    expect(() => calcularProventos(e)).toThrow(
      'valor em centavos fora da faixa',
    );
  },
);

it('calcula 120 minutos noturnos com hora reduzida de 53 minutos', () => {
  const e = entrada();
  e.consolidado.minutosNoturnos = 120;
  e.consolidado.horasTrabalhadasMinutos = 120;
  expect(calcularProventos(e)).toEqual([
    provento('SALARIO_BASE', 500_000),
    provento('ADICIONAL_NOTURNO', 1_029),
  ]);
});

it('bloqueia noturno agregado com salários diferentes sem rateio', () => {
  const e = entrada();
  e.consolidado.minutosNoturnos = 120;
  e.consolidado.horasTrabalhadasMinutos = 120;
  e.salarioVigente = duasVigencias();
  expect(() => calcularProventos(e)).toThrow(
    'minutos sem rateio por vigencia salarial',
  );
});

it('usa salário mínimo para insalubridade e base salarial para periculosidade', () => {
  const e = entrada();
  e.mestre.insalubridadeBps = 2_000;
  expect(calcularProventos(e)).toContainEqual(
    provento('INSALUBRIDADE', 32_420),
  );
  e.mestre.insalubridadeBps = null;
  e.mestre.periculosidadeBps = 3_000;
  expect(calcularProventos(e)).toContainEqual(
    provento('PERICULOSIDADE', 150_000),
  );
  e.mestre.insalubridadeBps = 2_000;
  expect(() => calcularProventos(e)).toThrow(
    'regra de adicionais simultaneos pendente',
  );
});

it('gera aviso de piso sem ajustar o salário', () => {
  const e = entrada();
  e.convenio = {
    id: 'cct',
    nome: 'CCT',
    de: '2026-01-01',
    ate: null,
    parametros: { pisoSalarialCentavos: 520_000 },
  };
  expect(avisosProventos(e)).toEqual(['salario abaixo do piso da convencao']);
  expect(calcularProventos(e)).toEqual([provento('SALARIO_BASE', 500_000)]);
});

it.each(['ferias', 'afastamentos'] as const)(
  'bloqueia snapshot com %s pendente',
  (campo) => {
    const e = entrada();
    e.consolidado = registrarPendencias(
      { ...snapshotZerado('vinculo'), diasUteisMes: 22 },
      [campo],
    );
    expect(() => calcularProventos(e)).toThrow(
      'snapshot de folha com pendencias',
    );
  },
);

it('rejeita centavos inseguros e minuto negativo', () => {
  const e = entrada();
  e.salarioVigente[0].valor = Number.MAX_SAFE_INTEGER + 1;
  expect(() => calcularProventos(e)).toThrow('salario da vigencia invalido');
  e.salarioVigente[0].valor = 500_000;
  e.consolidado.minutosNoturnos = -1;
  expect(() => calcularProventos(e)).toThrow('snapshot de folha invalido');
});

it('limita os dias declarados pela duração civil da competência, inclusive em ano bissexto', () => {
  const e = entrada();
  e.competencia = { ano: 2028, mes: 2 };
  e.consolidado.diasUteisMes = 29;
  e.calendario.diasUteisDaCompetencia = Array.from(
    { length: 29 },
    (_, indice) => `2028-02-${String(indice + 1).padStart(2, '0')}`,
  );
  e.salarioVigente[0].diasComVigor = 29;
  expect(calcularProventos(e)[0].valor).toBe(500_000);
  e.competencia.ano = 2026;
  e.calendario.diasUteisDaCompetencia = e.calendario.diasUteisDaCompetencia.map(
    (dia) => dia.replace('2028', '2026'),
  );
  expect(() => calcularProventos(e)).toThrow(
    'dias uteis da competencia nao confirmados',
  );
});

it('mantém a precisão até o limite seguro dos centavos e bloqueia overflow na verba', () => {
  const e = entrada();
  e.salarioVigente[0].valor = Number.MAX_SAFE_INTEGER;
  expect(calcularProventos(e)[0].valor).toBe(Number.MAX_SAFE_INTEGER);
  e.consolidado.minutosNoturnos = 1000;
  e.consolidado.horasTrabalhadasMinutos = 1000;
  e.mestre.minutosMensais = 60;
  expect(() => calcularProventos(e)).toThrow('valor em centavos fora da faixa');
});

it('usa a fração salarial sem arredondar previamente o adicional de periculosidade', () => {
  const e = entrada();
  e.consolidado.diasUteisMes = 2;
  e.calendario.diasUteisDaCompetencia = ['2026-03-02', '2026-03-03'];
  e.calendario.desligamento = '2026-03-02';
  e.salarioVigente = [vigencia(1, 1)];
  e.mestre.periculosidadeBps = 5_000;
  expect(calcularProventos(e)).toEqual([
    provento('SALARIO_BASE', 1),
    provento('PERICULOSIDADE', 0),
  ]);
});

it('rejeita calendário duplicado ainda que a quantidade declarada coincida', () => {
  const e = entrada();
  e.calendario.diasUteisDaCompetencia = [
    diasUteisMar[1],
    ...diasUteisMar.slice(1),
  ];
  expect(() => calcularProventos(e)).toThrow(
    'dias uteis da competencia nao confirmados',
  );
});

it('rejeita dia útil do vínculo sem vigência mesmo quando os dias somados parecem válidos', () => {
  const e = entrada();
  e.salarioVigente = [vigencia(500_000, 11, '2026-03-17')];
  expect(() => calcularProventos(e)).toThrow('cobertura salarial invalida');
});

it('rejeita vigências sobrepostas mesmo que a soma informada cubra o mês', () => {
  const e = entrada();
  e.salarioVigente = duasVigencias();
  e.salarioVigente[0].ate = '2026-03-16';
  expect(() => calcularProventos(e)).toThrow('cobertura salarial invalida');
});

it('rejeita cobertura com contagens redistribuídas indevidamente entre salários', () => {
  const e = entrada();
  e.salarioVigente = duasVigencias();
  e.salarioVigente[0].diasComVigor = 12;
  e.salarioVigente[1].diasComVigor = 10;
  expect(() => calcularProventos(e)).toThrow('dias de vigencia invalidos');
});

it('bloqueia noturno se um dia sem salário pode conter os minutos agregados', () => {
  const e = entrada();
  e.salarioVigente = [vigencia(500_000, 22, '2026-03-02')];
  e.consolidado.minutosNoturnos = 120;
  e.consolidado.horasTrabalhadasMinutos = 120;
  expect(() => calcularProventos(e)).toThrow('cobertura salarial invalida');
});

it('usa maior adicional noturno quando a convenção cobre o período do vínculo', () => {
  const e = entrada();
  e.consolidado.minutosNoturnos = 120;
  e.consolidado.horasTrabalhadasMinutos = 120;
  e.convenio = {
    id: 'cct',
    nome: 'CCT',
    de: '2026-03-01',
    ate: '2026-03-31',
    parametros: { adicionalNoturnoBps: 3_000 },
  };
  expect(calcularProventos(e)).toContainEqual(
    provento('ADICIONAL_NOTURNO', 1_544),
  );
  e.convenio.de = '2026-03-17';
  expect(() => calcularProventos(e)).toThrow(
    'minutos sem rateio por vigencia da convencao',
  );
  e.convenio.parametros.adicionalNoturnoBps = 1_000;
  expect(calcularProventos(e)).toContainEqual(
    provento('ADICIONAL_NOTURNO', 1_029),
  );
  e.convenio.parametros.adicionalNoturnoBps = 3_000;
  e.convenio.de = '2026-04-01';
  e.convenio.ate = null;
  expect(calcularProventos(e)).toContainEqual(
    provento('ADICIONAL_NOTURNO', 1_029),
  );
});

it('avisa sobre piso apenas nos dias úteis em que a convenção e o salário coexistem', () => {
  const e = entrada();
  e.salarioVigente = duasVigencias();
  e.convenio = {
    id: 'cct',
    nome: 'CCT',
    de: '2026-03-16',
    ate: null,
    parametros: { pisoSalarialCentavos: 310_000 },
  };
  expect(avisosProventos(e)).toEqual([]);
  e.convenio.de = '2026-03-13';
  expect(avisosProventos(e)).toEqual(['salario abaixo do piso da convencao']);
  e.convenio.parametros.pisoSalarialCentavos = NaN;
  expect(() => calcularProventos(e)).toThrow(
    'parametros da convencao invalidos',
  );
});

it('rejeita totais de HE ou noturno acima do trabalhado', () => {
  const e = entrada();
  e.consolidado.horasTrabalhadasMinutos = 120;
  e.consolidado.minutosHe50 = 70;
  e.consolidado.minutosHe100 = 60;
  expect(() => calcularProventos(e)).toThrow('minutos de proventos invalidos');
  e.consolidado.minutosHe50 = 0;
  e.consolidado.minutosHe100 = 0;
  e.consolidado.minutosNoturnos = 121;
  expect(() => calcularProventos(e)).toThrow('minutos de proventos invalidos');
});

it('rejeita entradas inválidas na apuração isolada de HE', () => {
  const e = entrada();
  expect(() =>
    calcularHorasExtras(
      { minutosHe50: -1, minutosHe100: 0 },
      500_000,
      e.mestre,
      {},
    ),
  ).toThrow('minutos de horas extras invalidos');
  expect(() =>
    calcularHorasExtras(
      { minutosHe50: 60, minutosHe100: 0 },
      Number.MAX_SAFE_INTEGER + 1,
      e.mestre,
      {},
    ),
  ).toThrow('salario da vigencia invalido');
});

it.each([
  ['2026-02-01', '2026-02-28', 6000, 6_818],
  ['2026-03-01', '2026-03-31', 6000, 7_273],
  ['2026-03-16', '2026-03-31', 5000, 6_818],
] as const)(
  'respeita a vigência da taxa de HE50 (%s até %s)',
  (de, ate, taxa, valor) => {
    const e = entrada();
    e.consolidado.minutosHe50 = 120;
    e.consolidado.horasTrabalhadasMinutos = 120;
    e.convenio = {
      id: 'cct',
      nome: 'CCT',
      de,
      ate,
      parametros: { adicionalHe50Bps: taxa },
    };
    expect(calcularProventos(e)).toContainEqual(provento('HE50', valor));
  },
);

it.each(['HE50', 'HE100'] as const)(
  'bloqueia taxa parcial diferente apenas se houver %s',
  (codigo) => {
    const e = entrada();
    e.consolidado.horasTrabalhadasMinutos = 120;
    if (codigo === 'HE50') e.consolidado.minutosHe50 = 120;
    else e.consolidado.minutosHe100 = 120;
    e.convenio = {
      id: 'cct',
      nome: 'CCT',
      de: '2026-03-16',
      ate: null,
      parametros: { adicionalHe50Bps: 6_000, adicionalHe100Bps: 11_000 },
    };
    expect(() => calcularProventos(e)).toThrow(
      'minutos sem rateio por vigencia da convencao',
    );
  },
);

it('limite parcial só bloqueia se puder mudar a classificação', () => {
  const periodo = { de: '2026-03-01', ate: '2026-03-31' };
  const parcial = {
    id: 'cct',
    nome: 'CCT',
    de: '2026-03-16',
    ate: null,
    parametros: { limiteHeMensalMinutos: 100 },
  };
  expect(classificarHorasComConvencao(50, 60, periodo, parcial)).toEqual({
    minutosHe50: 50,
    minutosHe100: 0,
  });
  expect(() => classificarHorasComConvencao(120, 60, periodo, parcial)).toThrow(
    'limite de horas extras sem rateio por vigencia da convencao',
  );
  expect(
    classificarHorasComConvencao(120, 60, periodo, {
      ...parcial,
      de: periodo.de,
    }),
  ).toEqual({ minutosHe50: 100, minutosHe100: 20 });
  expect(
    classificarHorasComConvencao(120, null, periodo, {
      ...parcial,
      de: periodo.de,
    }),
  ).toEqual({ minutosHe50: 100, minutosHe100: 20 });
});
