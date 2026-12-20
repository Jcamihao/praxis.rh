import {
  exigirSaldoSemSalarioBase,
  tratamentoDe,
  type CodigoVerba,
} from './verbas';

const tributavel = {
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
};
const semIncidencia = {
  tributavelInss: false,
  tributavelIrrf: false,
  baseFgts: false,
  indenizavel: false,
  compensavel: false,
};

it.each<CodigoVerba>([
  'SALARIO_BASE',
  'HE50',
  'HE100',
  'ADICIONAL_NOTURNO',
  'INSALUBRIDADE',
  'PERICULOSIDADE',
  'DSR_HE',
  'FERIAS',
  'TERCO_FERIAS',
  'FALTA',
  'DSR_FALTA',
])('inclui %s nas bases remuneratórias', (codigo) => {
  expect(tratamentoDe(codigo)).toEqual(tributavel);
});

it('classifica salário-família conforme o contrato de folha', () => {
  expect(tratamentoDe('SALARIO_FAMILIA')).toEqual({
    ...semIncidencia,
    indenizavel: true,
  });
  expect(tratamentoDe('ADIANTAMENTO')).toEqual(semIncidencia);
});

it.each<CodigoVerba>([
  'DESCONTO_UNIFORME',
  'DESCONTO_PLANO_SAUDE',
  'DESCONTO_OUTROS',
])('%s nao tem incidencia em INSS, IRRF nem FGTS', (codigo) => {
  expect(tratamentoDe(codigo)).toEqual(semIncidencia);
});

it.each<CodigoVerba>(['INDENIZADO', 'ESTORNO_FOLHA'])(
  'bloqueia tratamento ainda não definido para %s',
  (codigo) =>
    expect(() => tratamentoDe(codigo)).toThrow('tratamento da verba pendente'),
);

it('abono de ferias e indenizatorio: nada tributa', () => {
  expect(tratamentoDe('ABONO_FERIAS')).toEqual({
    ...semIncidencia,
    indenizavel: true,
  });
});

it('afastamento da empresa tributa como salario', () => {
  expect(tratamentoDe('AFASTAMENTO_EMPRESA')).toEqual(tributavel);
});

it('salario-maternidade tributa como salario e e marcado compensavel', () => {
  expect(tratamentoDe('SALARIO_MATERNIDADE')).toEqual({
    ...tributavel,
    compensavel: true,
  });
});

it('13o: 1a parcela nao sofre INSS nem IRRF, so base FGTS', () => {
  expect(tratamentoDe('DECIMO_1A_PARCELA')).toEqual({
    ...semIncidencia,
    baseFgts: true,
  });
});

it('13o: 2a parcela e proporcional tributam INSS, IRRF e FGTS', () => {
  expect(tratamentoDe('DECIMO_2A_PARCELA')).toEqual(tributavel);
  expect(tratamentoDe('DECIMO_PROPORCIONAL')).toEqual(tributavel);
});

it('13o: descontos de INSS e IRRF sao deducoes sem incidencia', () => {
  expect(tratamentoDe('DECIMO_INSS')).toEqual(semIncidencia);
  expect(tratamentoDe('DECIMO_IRRF')).toEqual(semIncidencia);
});

it('rescisao: ferias vencidas e proporcionais sao indenizatorias', () => {
  const indenizatoria = { ...semIncidencia, indenizavel: true };
  expect(tratamentoDe('FERIAS_VENCIDAS')).toEqual(indenizatoria);
  expect(tratamentoDe('FERIAS_PROPORCIONAIS')).toEqual(indenizatoria);
});

it('rescisao: aviso indenizado nao tem INSS nem IRRF, mas incide FGTS (Sumula 305 TST, a validar)', () => {
  expect(tratamentoDe('AVISO_INDENIZADO')).toEqual({
    ...semIncidencia,
    indenizavel: true,
    baseFgts: true,
  });
});

it('multa do FGTS nao e verba: fica como campo informativo da rescisao', () => {
  expect(() => tratamentoDe('MULTA_FGTS40' as CodigoVerba)).toThrow(
    'codigo de verba invalido',
  );
});

it('guarda: saldo de salario nao pode vir junto com salario base na mesma linha', () => {
  expect(() =>
    exigirSaldoSemSalarioBase(['SALARIO_BASE', 'SALDO_SALARIO']),
  ).toThrow('saldo de salario nao soma ao salario base do mes');
  expect(() =>
    exigirSaldoSemSalarioBase(['SALARIO_BASE', 'HE50']),
  ).not.toThrow();
  expect(() => exigirSaldoSemSalarioBase(['SALDO_SALARIO'])).not.toThrow();
});

it('rescisao: saldo de salario tributa como salario e aviso descontado nao tributa', () => {
  expect(tratamentoDe('SALDO_SALARIO')).toEqual(tributavel);
  expect(tratamentoDe('AVISO_DESCONTADO')).toEqual(semIncidencia);
});
