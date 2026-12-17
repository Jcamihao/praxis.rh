import { DIAS_MAXIMO, lerDiasDoTeste } from './dias-do-teste';
import { ErroDeUso } from './criar-escritorio';

describe('lerDiasDoTeste', () => {
  it('aceita inteiros de 1 a 365, com espaco nas bordas', () => {
    expect(lerDiasDoTeste('1')).toBe(1);
    expect(lerDiasDoTeste(' 14 ')).toBe(14);
    expect(lerDiasDoTeste(String(DIAS_MAXIMO))).toBe(DIAS_MAXIMO);
  });

  it.each(['0', '366', '-1', '1.5', '', 'abc', '1e2', '14 dias'])(
    'recusa %j com erro de uso que nao ecoa o valor',
    (texto) => {
      const erro: unknown = (() => {
        try {
          lerDiasDoTeste(texto);
        } catch (e) {
          return e;
        }
        return null;
      })();
      expect(erro).toBeInstanceOf(ErroDeUso);
      expect((erro as Error).message).toBe(
        'dias do teste invalido: use 1 a 365',
      );
    },
  );

  it('ausente (undefined) e erro de uso', () => {
    expect(() => lerDiasDoTeste(undefined)).toThrow(ErroDeUso);
  });
});
