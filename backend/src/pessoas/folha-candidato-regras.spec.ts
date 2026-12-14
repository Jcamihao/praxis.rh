import { BadRequestException } from '@nestjs/common';
import {
  validarBanco,
  validarDadosFolha,
  validarDependentes,
  validarEscolaridade,
  validarPis,
} from './folha-candidato-regras';

// Mensagem da excecao de regra (400), sem o valor digitado.
function erroDe(fn: () => unknown): BadRequestException {
  try {
    fn();
  } catch (erro) {
    return erro as BadRequestException;
  }
  throw new Error('esperava erro');
}

const DEPENDENTE = {
  nome: 'Ana Souza',
  cpf: '529.982.247-25',
  nascimento: '2015-03-10',
  parentesco: 'FILHO',
};
const BANCO = {
  banco: '341',
  agencia: '1234-5',
  conta: '12345-6',
  tipo: 'CORRENTE',
};

describe('validarPis', () => {
  it('aceita PIS valido e grava so os digitos', () => {
    expect(validarPis('12345678900')).toBe('12345678900');
    expect(validarPis('123.45678.90-0')).toBe('12345678900');
  });

  it('recusa digito verificador errado', () => {
    expect(() => validarPis('12345678901')).toThrow(
      new BadRequestException('pis invalido'),
    );
  });

  it.each(['1234567890', '123456789001', '', 42, null])(
    'recusa formato errado (%p)',
    (valor) => {
      expect(erroDe(() => validarPis(valor)).message).toBe('pis invalido');
    },
  );

  it('a mensagem nunca ecoa o valor digitado', () => {
    expect(erroDe(() => validarPis('123.45678.90-1')).message).not.toContain(
      '123',
    );
  });
});

describe('validarBanco', () => {
  it('normaliza mascara de agencia e conta', () => {
    expect(validarBanco(BANCO)).toEqual({
      banco: '341',
      agencia: '12345',
      conta: '123456',
      tipo: 'CORRENTE',
    });
  });

  it('aceita agencia com digito alfanumerico e os tres tipos de conta', () => {
    expect(validarBanco({ ...BANCO, agencia: '0001X' }).agencia).toBe('0001X');
    expect(validarBanco({ ...BANCO, tipo: 'POUPANCA' }).tipo).toBe('POUPANCA');
    expect(validarBanco({ ...BANCO, tipo: 'SALARIO' }).tipo).toBe('SALARIO');
  });

  it.each([
    { ...BANCO, banco: '34' },
    { ...BANCO, banco: '3411' },
    { ...BANCO, agencia: '12345678' },
    { ...BANCO, conta: '1' },
    { ...BANCO, conta: '12345-X' },
    { ...BANCO, tipo: 'OUTRA' },
    'nao e objeto',
    null,
  ])('recusa banco invalido (%#)', (valor) => {
    expect(erroDe(() => validarBanco(valor)).message).toBe('banco invalido');
  });
});

describe('validarDependentes', () => {
  it('aceita lista vazia e ate 10 dependentes, com nome aparado', () => {
    expect(validarDependentes([])).toEqual([]);
    const dez = Array.from({ length: 10 }, (_, i) => ({
      ...DEPENDENTE,
      nome: '  Dep ' + i + '  ',
      cpf: cpfUnico(i),
    }));
    const validos = validarDependentes(dez);
    expect(validos).toHaveLength(10);
    expect(validos[0].nome).toBe('Dep 0');
    expect(validos[0].cpf).toBe(cpfUnico(0).replace(/\D/g, ''));
  });

  it('recusa mais de 10 dependentes', () => {
    const onze = Array.from({ length: 11 }, (_, i) => ({
      ...DEPENDENTE,
      cpf: cpfUnico(i),
    }));
    expect(erroDe(() => validarDependentes(onze)).message).toBe(
      'dependentes invalidos',
    );
  });

  it('recusa CPF repetido no mesmo array', () => {
    expect(
      erroDe(() =>
        validarDependentes([DEPENDENTE, { ...DEPENDENTE, nome: 'Outro Nome' }]),
      ).message,
    ).toBe('dependente repetido');
  });

  it.each([
    { ...DEPENDENTE, nome: 'A' },
    { ...DEPENDENTE, nome: 'x'.repeat(121) },
    { ...DEPENDENTE, cpf: '111.111.111-11' },
    { ...DEPENDENTE, nascimento: '2015-02-30' },
    { ...DEPENDENTE, nascimento: '2999-01-01' },
    { ...DEPENDENTE, parentesco: 'PRIMO' },
    'nao e objeto',
  ])('recusa dependente invalido (%#)', (dependente) => {
    expect(erroDe(() => validarDependentes([dependente])).message).toBe(
      'dependentes invalidos',
    );
  });

  it('recusa quando o valor nao e lista', () => {
    expect(erroDe(() => validarDependentes(DEPENDENTE)).message).toBe(
      'dependentes invalidos',
    );
  });
});

describe('validarEscolaridade', () => {
  it('aceita valor da lista e recusa o resto', () => {
    expect(validarEscolaridade('MEDIO_COMPLETO')).toBe('MEDIO_COMPLETO');
    expect(erroDe(() => validarEscolaridade('DOUTOR')).message).toBe(
      'escolaridade invalida',
    );
  });
});

describe('validarDadosFolha', () => {
  it('chave ausente fica fora do resultado (nao mexe)', () => {
    expect(validarDadosFolha({})).toEqual({});
    expect(validarDadosFolha({ escolaridade: 'MESTRADO' })).toEqual({
      escolaridade: 'MESTRADO',
    });
  });

  it('null passa como null (limpa) sem validar', () => {
    expect(
      validarDadosFolha({
        pis: null,
        banco: null,
        dependentes: null,
        escolaridade: null,
      }),
    ).toEqual({
      pis: null,
      banco: null,
      dependentes: null,
      escolaridade: null,
    });
  });

  it('valida cada campo enviado e devolve os valores normalizados', () => {
    expect(
      validarDadosFolha({
        pis: '123.45678.90-0',
        banco: BANCO,
        dependentes: [],
      }),
    ).toEqual({
      pis: '12345678900',
      banco: validarBanco(BANCO),
      dependentes: [],
    });
  });

  it('um campo invalido recusa o pacote inteiro', () => {
    expect(() =>
      validarDadosFolha({ pis: '12345678900', escolaridade: 'X' }),
    ).toThrow(new BadRequestException('escolaridade invalida'));
  });
});

describe('limites extras de PIS e nascimento', () => {
  it.each(['00000000000', '11111111111', '99999999999'])(
    'recusa PIS com os 11 digitos repetidos (%s)',
    (pis) => {
      expect(erroDe(() => validarPis(pis)).message).toBe('pis invalido');
    },
  );

  it('recusa nascimento de dependente antes de 1900-01-01', () => {
    expect(
      erroDe(() =>
        validarDependentes([{ ...DEPENDENTE, nascimento: '1899-12-31' }]),
      ).message,
    ).toBe('dependentes invalidos');
  });

  it('aceita nascimento de dependente em 1900-01-01', () => {
    const [dependente] = validarDependentes([
      { ...DEPENDENTE, nascimento: '1900-01-01' },
    ]);
    expect(dependente.nascimento).toBe('1900-01-01');
  });
});

// CPFs validos distintos (DV calculado): sufixo i muda os digitos base.
function cpfUnico(i: number): string {
  const base = [1, 2, 3, 4, 5, 6, 7, 8, i];
  const dv1 = dvCpf(base, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvCpf([...base, dv1], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return [...base, dv1, dv2].join('');
}

function dvCpf(digitos: number[], pesos: number[]): number {
  const soma = digitos.reduce((t, d, i) => t + d * pesos[i], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}
