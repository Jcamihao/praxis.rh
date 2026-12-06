import { UnprocessableEntityException } from '@nestjs/common';
import { validarCnpj, validarCpf } from './documentos-br';

function erroDe(fn: () => unknown): unknown {
  try {
    fn();
  } catch (erro) {
    return erro;
  }
  return undefined;
}

describe('validarCnpj', () => {
  it.each([
    ['com mascara', '11.222.333/0001-81'],
    ['so digitos', '11222333000181'],
    ['com espacos', ' 11.222.333/0001-81 '],
  ])('aceita %s e devolve so os digitos', (_, valor) => {
    expect(validarCnpj(valor)).toBe('11222333000181');
  });

  it.each([
    ['digito verificador errado', '11222333000182'],
    ['tamanho errado', '1122233300018'],
    ['sequencia repetida', '11111111111111'],
    ['letras no meio', '1122233300018A'],
  ])('recusa %s com 422 e sem ecoar o valor', (_, valor) => {
    const erro = erroDe(() => validarCnpj(valor));
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe('cnpj invalido');
    expect((erro as Error).message).not.toContain(valor.replace(/\D/g, ''));
  });
});

describe('validarCpf', () => {
  it.each([
    ['com mascara', '529.982.247-25'],
    ['so digitos', '52998224725'],
    ['com espacos', ' 529.982.247-25 '],
  ])('aceita %s e devolve so os digitos', (_, valor) => {
    expect(validarCpf(valor)).toBe('52998224725');
  });

  it.each([
    ['digito verificador errado', '52998224726'],
    ['tamanho errado', '5299822472'],
    ['sequencia repetida', '11111111111'],
    ['letras', '5299822472A'],
  ])('recusa %s com 422 e sem ecoar o valor', (_, valor) => {
    const erro = erroDe(() => validarCpf(valor));
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as Error).message).toBe('cpf invalido');
  });
});
