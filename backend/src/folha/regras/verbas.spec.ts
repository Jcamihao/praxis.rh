import { tratamentoDe, type CodigoVerba } from './verbas';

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
