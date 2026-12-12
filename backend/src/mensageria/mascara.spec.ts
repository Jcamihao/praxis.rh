import { mascaraEmail } from './mascara';

describe('mascaraEmail (nunca expor o destinatario inteiro na API)', () => {
  it('dominio comum: primeira letra de cada parte', () => {
    expect(mascaraEmail('joao.marcos@gmail.com')).toBe('j***@g***.com');
  });

  it('um caractere por parte', () => {
    expect(mascaraEmail('a@b.com')).toBe('a***@b***.com');
  });

  it('subdominios: so o TLD final fica visivel', () => {
    expect(mascaraEmail('maria@mail.corp.empresas.com.br')).toBe(
      'm***@m***.br',
    );
  });

  it('sem @ ou vazio: nada vaza', () => {
    expect(mascaraEmail('sem-arroba')).toBe('*');
    expect(mascaraEmail('')).toBe('*');
  });
});
