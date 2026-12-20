import { describe, expect, it } from 'vitest';
import {
  acoesDaObrigacao,
  competenciaDaData,
  competenciaValida,
} from './calendario';

describe('calendário de obrigações', () => {
  it('aceita só competência AAAA-MM de mês existente', () => {
    expect(competenciaValida('2027-01')).toBe(true);
    expect(competenciaValida('2027-12')).toBe(true);
    expect(competenciaValida('2027-13')).toBe(false);
    expect(competenciaValida('2027-1')).toBe(false);
    expect(competenciaValida('')).toBe(false);
  });

  it('tira a competência da data ISO', () => {
    expect(competenciaDaData('2027-03-19')).toBe('2027-03');
  });

  it('a fazer só conferida', () => {
    expect(acoesDaObrigacao('A_FAZER', false)).toEqual([
      { para: 'CONFERIDO', rotulo: 'Marcar como conferida' },
    ]);
  });

  it('conferida transmite ou volta a fazer', () => {
    expect(acoesDaObrigacao('CONFERIDO', false)).toEqual([
      { para: 'TRANSMITIDO', rotulo: 'Marcar como transmitida' },
      { para: 'A_FAZER', rotulo: 'Desfazer conferência' },
    ]);
  });

  it('desfazer transmissão é só do ADMIN', () => {
    expect(acoesDaObrigacao('TRANSMITIDO', false)).toEqual([]);
    expect(acoesDaObrigacao('TRANSMITIDO', true)).toEqual([
      { para: 'CONFERIDO', rotulo: 'Desfazer transmissão' },
    ]);
  });
});
