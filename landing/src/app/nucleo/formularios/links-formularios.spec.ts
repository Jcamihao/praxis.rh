import { describe, expect, it } from 'vitest';
import {
  linkGoogleFormsValido,
  validarLinksFormularios,
} from './links-formularios';

const VALIDOS = {
  testeGratis: 'https://forms.gle/abc123',
  aviso: 'https://docs.google.com/forms/d/e/1FAIpQLSf/viewform',
};
const PLACEHOLDERS = {
  testeGratis: 'https://forms.gle/SEU_ID_TESTE_GRATIS',
  aviso: 'https://forms.gle/SEU_ID_AVISO',
};

describe('linkGoogleFormsValido', () => {
  it('aceita forms.gle e docs.google.com/forms', () => {
    expect(linkGoogleFormsValido(VALIDOS.testeGratis)).toBe(true);
    expect(linkGoogleFormsValido(VALIDOS.aviso)).toBe(true);
  });

  it.each([
    '',
    'https://forms.gle/SEU_ID_AVISO',
    'http://forms.gle/abc123',
    'https://forms.gle/',
    'https://exemplo.com/forms/abc',
    'https://docs.google.com/document/d/abc',
    'https://formspree.io/f/abc',
  ])('rejeita %s', (link) => {
    expect(linkGoogleFormsValido(link)).toBe(false);
  });
});

describe('validarLinksFormularios', () => {
  it('em produção devolve links válidos', () => {
    expect(validarLinksFormularios(VALIDOS, true)).toBe(VALIDOS);
  });

  it('em produção recusa placeholder com mensagem clara', () => {
    expect(() => validarLinksFormularios(PLACEHOLDERS, true)).toThrow(
      'Link do Google Forms inválido ou ainda placeholder (testeGratis): preencha src/environments/environment.ts',
    );
  });

  it('em produção recusa um só link inválido', () => {
    expect(() =>
      validarLinksFormularios({ ...VALIDOS, aviso: PLACEHOLDERS.aviso }, true),
    ).toThrow('(aviso)');
  });

  it('no desenvolvimento aceita placeholders', () => {
    expect(validarLinksFormularios(PLACEHOLDERS, false)).toBe(PLACEHOLDERS);
  });
});
