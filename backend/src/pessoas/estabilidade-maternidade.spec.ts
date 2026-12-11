import {
  dataNaJanela,
  estabilidadeAteDaData,
  janelaDaLicenca,
  janelasDoVinculo,
  motivoJustaCausaValido,
  type LicencaParaEstabilidade,
} from './estabilidade-maternidade';
import { somarMeses } from '../ferias/regras';

const maternidade = (
  inicio: string,
  fim: string,
  situacao = 'REGISTRADA',
): LicencaParaEstabilidade => ({
  tipo: 'LICENCA',
  especie: 'MATERNIDADE',
  situacao,
  inicio,
  fim,
});

describe('somarMeses com clamp no ultimo dia do mes (usado pela janela)', () => {
  it('31 de janeiro + 1 mes = 28 de fevereiro', () => {
    expect(somarMeses('2027-01-31', 1)).toBe('2027-02-28');
  });

  it('30 de setembro + 5 meses = 28 de fevereiro (ano nao bissexto)', () => {
    expect(somarMeses('2026-09-30', 5)).toBe('2027-02-28');
  });

  it('29 de fevereiro de ano bissexto + 12 meses = 28 de fevereiro do ano seguinte', () => {
    expect(somarMeses('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('29 de fevereiro de ano bissexto + 48 meses = 29 de fevereiro', () => {
    expect(somarMeses('2028-02-29', 48)).toBe('2032-02-29');
  });

  it('31 de agosto + 5 meses = 31 de janeiro', () => {
    expect(somarMeses('2026-08-31', 5)).toBe('2027-01-31');
  });
});

describe('janelaDaLicenca', () => {
  it('estabilidade termina 5 meses depois do fim da licenca', () => {
    expect(
      janelaDaLicenca({ inicio: '2026-03-01', fim: '2026-04-30' }),
    ).toEqual({
      inicio: '2026-03-01',
      fim: '2026-04-30',
      estabilidadeAte: '2026-09-30',
    });
  });

  it('fim em 31 de agosto termina em 31 de janeiro', () => {
    expect(
      janelaDaLicenca({ inicio: '2026-06-01', fim: '2026-08-31' })
        .estabilidadeAte,
    ).toBe('2027-01-31');
  });
});

describe('dataNaJanela (inclusive nas duas pontas)', () => {
  const janela = janelaDaLicenca({ inicio: '2026-03-01', fim: '2026-04-30' });

  it('dia anterior ao inicio fica fora', () => {
    expect(dataNaJanela('2026-02-28', janela)).toBe(false);
  });

  it('o proprio inicio fica dentro', () => {
    expect(dataNaJanela('2026-03-01', janela)).toBe(true);
  });

  it('fim da estabilidade (fim + 5 meses) fica dentro', () => {
    expect(dataNaJanela('2026-09-30', janela)).toBe(true);
  });

  it('um dia depois do fim da estabilidade fica fora', () => {
    expect(dataNaJanela('2026-10-01', janela)).toBe(false);
  });
});

describe('janelasDoVinculo', () => {
  it('licenca cancelada nao gera janela', () => {
    expect(
      janelasDoVinculo([maternidade('2026-03-01', '2026-04-30', 'CANCELADA')]),
    ).toEqual([]);
  });

  it('licenca pedida (pendente) nao gera janela', () => {
    expect(
      janelasDoVinculo([maternidade('2026-03-01', '2026-04-30', 'PEDIDA')]),
    ).toEqual([]);
  });

  it('licenca prevista gera janela', () => {
    expect(
      janelasDoVinculo([maternidade('2026-03-01', '2026-04-30', 'PREVISTA')]),
    ).toHaveLength(1);
  });

  it('licenca que nao e de maternidade (outra especie) nao gera janela', () => {
    const outra = {
      ...maternidade('2026-03-01', '2026-04-30'),
      especie: 'OUTRA',
    };
    expect(janelasDoVinculo([outra])).toEqual([]);
  });

  it('ferias e atestado nao geram janela', () => {
    const ferias = {
      ...maternidade('2026-03-01', '2026-04-30'),
      tipo: 'FERIAS',
      especie: null,
    };
    expect(janelasDoVinculo([ferias])).toEqual([]);
  });
});

describe('estabilidadeAteDaData', () => {
  it('data fora de qualquer janela = null', () => {
    const janelas = janelasDoVinculo([maternidade('2026-03-01', '2026-04-30')]);
    expect(estabilidadeAteDaData('2026-12-01', janelas)).toBeNull();
  });

  it('data dentro de uma das licencas devolve o fim daquela janela', () => {
    const janelas = janelasDoVinculo([
      maternidade('2026-03-01', '2026-04-30'),
      maternidade('2027-06-01', '2027-07-31'),
    ]);
    expect(estabilidadeAteDaData('2027-06-15', janelas)).toBe('2027-12-31');
  });

  it('data em duas janelas devolve o fim mais tarde', () => {
    const janelas = janelasDoVinculo([
      maternidade('2026-03-01', '2026-04-30'),
      maternidade('2026-06-01', '2026-08-31'),
    ]);
    expect(estabilidadeAteDaData('2026-09-15', janelas)).toBe('2027-01-31');
  });
});

describe('motivoJustaCausaValido (10 a 500 caracteres apos trim)', () => {
  it('9 caracteres = invalido', () => {
    expect(motivoJustaCausaValido('123456789')).toBeNull();
  });

  it('10 caracteres = valido', () => {
    expect(motivoJustaCausaValido('1234567890')).toBe('1234567890');
  });

  it('500 caracteres = valido', () => {
    const m = 'a'.repeat(500);
    expect(motivoJustaCausaValido(m)).toBe(m);
  });

  it('501 caracteres = invalido', () => {
    expect(motivoJustaCausaValido('a'.repeat(501))).toBeNull();
  });

  it('espacos nas pontas nao contam', () => {
    expect(motivoJustaCausaValido('   123456789   ')).toBeNull();
  });

  it('nao texto = invalido', () => {
    expect(motivoJustaCausaValido(12345678901)).toBeNull();
  });
});
