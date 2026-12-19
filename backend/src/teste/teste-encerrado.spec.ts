import { calcularTesteAte, testeEncerrado } from './teste-encerrado';

const ABERTURA = new Date('2026-12-01T12:00:00.000Z');
const UM_DIA_MS = 24 * 60 * 60 * 1000;

describe('testeEncerrado', () => {
  it('sem teste (null) nunca encerra', () => {
    expect(testeEncerrado(null, new Date('2099-01-01T00:00:00.000Z'))).toBe(
      false,
    );
  });

  it('encerra exatamente no instante de testeAte (limite incluido)', () => {
    const ate = new Date('2026-12-15T12:00:00.000Z');
    expect(testeEncerrado(ate, ate)).toBe(true);
  });

  it('1 ms antes de testeAte ainda nao encerrou', () => {
    const ate = new Date('2026-12-15T12:00:00.000Z');
    expect(testeEncerrado(ate, new Date(ate.getTime() - 1))).toBe(false);
  });

  it('depois de testeAte encerra', () => {
    const ate = new Date('2026-12-15T12:00:00.000Z');
    expect(testeEncerrado(ate, new Date(ate.getTime() + 1))).toBe(true);
  });
});

describe('calcularTesteAte', () => {
  it('soma N dias exatos em milissegundos', () => {
    expect(calcularTesteAte(ABERTURA, 14).getTime()).toBe(
      ABERTURA.getTime() + 14 * UM_DIA_MS,
    );
  });

  it('nao muda a abertura original', () => {
    const copia = new Date(ABERTURA.getTime());
    calcularTesteAte(ABERTURA, 3);
    expect(ABERTURA.getTime()).toBe(copia.getTime());
  });
});
