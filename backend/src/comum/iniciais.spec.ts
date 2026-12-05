import { iniciais } from './iniciais';

describe('iniciais', () => {
  it('primeira e ultima palavra, em maiuscula', () => {
    expect(iniciais('ana paula souza')).toBe('AS');
  });

  it('nome de uma palavra: uma letra', () => {
    expect(iniciais('maria')).toBe('M');
  });

  it('espacos sobrando nao contam', () => {
    expect(iniciais('  João   da Silva ')).toBe('JS');
  });

  it('vazio ou so espacos: vazio', () => {
    expect(iniciais('   ')).toBe('');
  });

  it('letra acentuada inicial conta como uma letra', () => {
    expect(iniciais('Ébano Ramos')).toBe('ÉR');
  });
});
