import { ErroDeUso } from './criar-escritorio';
import { formatarSaida, lerArgumentos } from './teste-escritorio';

const UUID = '6f1c2a3e-1111-4222-8333-444455556666';

describe('lerArgumentos (escritorio:teste)', () => {
  it('--dias N vira pedido com dias', () => {
    expect(lerArgumentos(['--escritorio', UUID, '--dias', '14'])).toEqual({
      escritorioId: UUID,
      dias: 14,
    });
  });

  it('--limpar vira pedido sem dias (dias null)', () => {
    expect(lerArgumentos(['--escritorio', UUID, '--limpar'])).toEqual({
      escritorioId: UUID,
      dias: null,
    });
  });

  it('--limpar aceito antes dos pares', () => {
    expect(lerArgumentos(['--limpar', '--escritorio', UUID]).dias).toBeNull();
  });

  it('dias e limpar juntos: erro de uso', () => {
    expect(() =>
      lerArgumentos(['--escritorio', UUID, '--dias', '5', '--limpar']),
    ).toThrow(ErroDeUso);
  });

  it('nem dias nem limpar: erro de uso', () => {
    expect(() => lerArgumentos(['--escritorio', UUID])).toThrow(ErroDeUso);
  });

  it('dias fora da faixa: erro sem ecoar o valor', () => {
    const erro: unknown = (() => {
      try {
        lerArgumentos(['--escritorio', UUID, '--dias', '999']);
      } catch (e) {
        return e;
      }
      return null;
    })();
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).not.toContain('999');
  });

  it('uuid invalido: erro sem eco do valor', () => {
    const erro: unknown = (() => {
      try {
        lerArgumentos(['--escritorio', 'segredo-123', '--limpar']);
      } catch (e) {
        return e;
      }
      return null;
    })();
    expect(erro).toBeInstanceOf(ErroDeUso);
    expect((erro as Error).message).not.toContain('segredo-123');
  });
});

describe('formatarSaida (escritorio:teste)', () => {
  it('com teste: mostra a data ISO', () => {
    expect(formatarSaida(new Date('2026-12-31T12:00:00.000Z'))).toBe(
      'teste ate 2026-12-31T12:00:00.000Z',
    );
  });

  it('sem teste: sem teste', () => {
    expect(formatarSaida(null)).toBe('sem teste');
  });
});
