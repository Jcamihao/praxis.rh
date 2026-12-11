import { formatarCnpj, mascararCpf } from './holerite-documentos';

describe('mascararCpf', () => {
  it('mostra so os 6 digitos do meio no formato do projeto', () => {
    expect(mascararCpf('12345678909')).toBe('***.456.789-**');
  });

  it('aceita CPF com pontuacao e devolve a mesma mascara', () => {
    expect(mascararCpf('123.456.789-09')).toBe('***.456.789-**');
  });

  it.each([
    ['nulo', null],
    ['9 digitos', '123456789'],
    ['10 digitos', '1234567890'],
    ['12 digitos', '123456789012'],
    ['vazio', ''],
  ])('devolve null para CPF %s', (_nome, cpf) => {
    expect(mascararCpf(cpf)).toBeNull();
  });
});

describe('formatarCnpj', () => {
  it('formata 14 digitos como XX.XXX.XXX/XXXX-XX', () => {
    expect(formatarCnpj('11222333000183')).toBe('11.222.333/0001-83');
  });

  it('aceita CNPJ ja formatado', () => {
    expect(formatarCnpj('11.222.333/0001-83')).toBe('11.222.333/0001-83');
  });

  it('devolve null com menos de 14 digitos', () => {
    expect(formatarCnpj('1122233300018')).toBeNull();
  });
});
