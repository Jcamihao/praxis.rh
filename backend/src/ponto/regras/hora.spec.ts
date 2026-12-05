import {
  horaParaMinutos,
  minutoDoDiaEmSaoPaulo,
  minutosParaHora,
} from './hora';

describe('hora', () => {
  it('converte HH:MM em minutos e volta', () => {
    expect(horaParaMinutos('09:00')).toBe(540);
    expect(horaParaMinutos('23:59')).toBe(1439);
    expect(minutosParaHora(540)).toBe('09:00');
    expect(minutosParaHora(0)).toBe('00:00');
  });

  it('recusa hora fora de 00:00 a 23:59 e formato sem zero a esquerda', () => {
    expect(() => horaParaMinutos('24:00')).toThrow('hora invalida');
    expect(() => horaParaMinutos('9:00')).toThrow('hora invalida');
    expect(() => horaParaMinutos('10:60')).toThrow('hora invalida');
  });

  it('minuto do dia usa o relogio de Sao Paulo (UTC-3), nao o UTC', () => {
    // 02:30 UTC do dia 5 = 23:30 do dia 4 em Sao Paulo.
    expect(minutoDoDiaEmSaoPaulo(new Date('2026-12-05T02:30:00Z'))).toBe(
      23 * 60 + 30,
    );
    // 03:00 UTC = 00:00 em Sao Paulo: a virada do dia civil.
    expect(minutoDoDiaEmSaoPaulo(new Date('2026-12-05T03:00:00Z'))).toBe(0);
  });
});
