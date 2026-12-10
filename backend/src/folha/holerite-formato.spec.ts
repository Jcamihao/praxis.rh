import { BadRequestException } from '@nestjs/common';
import { escolherFormato } from './holerite-formato';

describe('escolherFormato', () => {
  it.each([
    [undefined, 'json'],
    ['', 'json'],
    ['json', 'json'],
    ['pdf', 'pdf'],
  ])('formato %p resolve para %s', (entrada, esperado) => {
    expect(escolherFormato(entrada)).toBe(esperado);
  });

  it.each(['xml', 'PDF', 'pdf ', 'json,pdf', 'pdf&x'])(
    'recusa %p com 400 sem eco do valor',
    (entrada) => {
      let erro: unknown;
      try {
        escolherFormato(entrada);
      } catch (e) {
        erro = e;
      }
      expect(erro).toBeInstanceOf(BadRequestException);
      expect(
        JSON.stringify((erro as BadRequestException).getResponse()),
      ).not.toContain(entrada);
    },
  );

  it('formato repetido (array) e recusado com 400', () => {
    const repetido = ['pdf', 'pdf'] as unknown as string;
    expect(() => escolherFormato(repetido)).toThrow(BadRequestException);
  });
});
