import { chavePixValida, ehTipoChavePix } from './chave-destino';

describe('chave de destino (informativa)', () => {
  it('aceita uma chave válida de cada tipo', () => {
    expect(chavePixValida('CPF', '529.982.247-25')).toBe(true);
    expect(chavePixValida('CNPJ', '11.222.333/0001-81')).toBe(true);
    expect(chavePixValida('EMAIL', 'ana@empresa.com.br')).toBe(true);
    expect(chavePixValida('TELEFONE', '+5511999998888')).toBe(true);
    expect(
      chavePixValida('ALEATORIA', '123e4567-e89b-12d3-a456-426614174000'),
    ).toBe(true);
  });

  it('recusa uma chave inválida de cada tipo', () => {
    expect(chavePixValida('CPF', '529.982.247-24')).toBe(false);
    expect(chavePixValida('CPF', '11111111111')).toBe(false);
    expect(chavePixValida('CNPJ', '11.222.333/0001-82')).toBe(false);
    expect(chavePixValida('EMAIL', 'ana@')).toBe(false);
    expect(chavePixValida('TELEFONE', '11999998888')).toBe(false);
    expect(chavePixValida('TELEFONE', '+55119')).toBe(false);
    expect(chavePixValida('ALEATORIA', 'nao-e-uuid')).toBe(false);
  });

  it('recusa tipo fora da lista fechada', () => {
    expect(ehTipoChavePix('PHONE')).toBe(false);
    expect(chavePixValida('PHONE', '+5511999998888')).toBe(false);
  });
});
