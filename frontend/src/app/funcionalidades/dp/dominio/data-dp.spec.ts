import { describe, expect, it } from 'vitest';
import {
  brParaIsoDataHora,
  diasEntre,
  hojeIso,
  isoParaBrDataHora,
  mascararDataHora,
} from './data-dp';

describe('mascararDataHora', () => {
  it('mascara dd/mm/aaaa hh:mm enquanto digita', () => {
    expect(mascararDataHora('1')).toBe('1');
    expect(mascararDataHora('0112')).toBe('01/12');
    expect(mascararDataHora('01122026')).toBe('01/12/2026');
    expect(mascararDataHora('011220260')).toBe('01/12/2026 0');
    expect(mascararDataHora('0112202609')).toBe('01/12/2026 09');
    expect(mascararDataHora('011220260915')).toBe('01/12/2026 09:15');
  });

  it('corta em 12 dígitos e ignora letras', () => {
    expect(mascararDataHora('01a12b2026c0915999')).toBe('01/12/2026 09:15');
  });
});

describe('brParaIsoDataHora', () => {
  it('converte dd/mm/aaaa hh:mm para AAAA-MM-DDTHH:mm', () => {
    expect(brParaIsoDataHora('01/12/2026 09:15')).toBe('2026-12-01T09:15');
  });

  it('recusa data que não existe', () => {
    expect(brParaIsoDataHora('31/02/2026 09:15')).toBeNull();
  });

  it('recusa hora ou minuto fora da faixa', () => {
    expect(brParaIsoDataHora('01/12/2026 24:00')).toBeNull();
    expect(brParaIsoDataHora('01/12/2026 09:60')).toBeNull();
  });

  it('recusa texto incompleto ou sem hora', () => {
    expect(brParaIsoDataHora('01/12/2026')).toBeNull();
    expect(brParaIsoDataHora('01/12/2026 0915')).toBeNull();
    expect(brParaIsoDataHora('')).toBeNull();
  });
});

describe('isoParaBrDataHora', () => {
  it('converte AAAA-MM-DDTHH:mm para dd/mm/aaaa hh:mm', () => {
    expect(isoParaBrDataHora('2026-12-01T09:15')).toBe('01/12/2026 09:15');
  });

  it('devolve vazio quando o valor não é ISO', () => {
    expect(isoParaBrDataHora('')).toBe('');
    expect(isoParaBrDataHora('2026-12-01')).toBe('');
  });
});

describe('diasEntre', () => {
  it('conta dias corridos e atravessa mês e ano', () => {
    expect(diasEntre('2026-12-14', '2026-12-16')).toBe(2);
    expect(diasEntre('2026-12-31', '2027-01-02')).toBe(2);
  });

  it('é negativo quando a data final é antes', () => {
    expect(diasEntre('2026-12-14', '2026-12-10')).toBe(-4);
  });

  it('é zero no mesmo dia', () => {
    expect(diasEntre('2026-12-14', '2026-12-14')).toBe(0);
  });
});

describe('hojeIso', () => {
  it('usa o dia local em AAAA-MM-DD, com zero à esquerda', () => {
    expect(hojeIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(hojeIso(new Date(2026, 11, 14, 0, 1))).toBe('2026-12-14');
  });
});
