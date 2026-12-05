import { BadRequestException } from '@nestjs/common';
import {
  diaCivilValido,
  diaComoData,
  diasAteVencer,
  estaAtrasado,
  tituloValido,
} from './regras';

// 2026-12-04 15:00 UTC = 2026-12-04 12:00 em Sao Paulo. Madrugada UTC cai no dia anterior em SP.
const MEIO_DIA_SP = new Date('2026-12-04T15:00:00Z');
const MADRUGADA_UTC_EM_SP_E_ONTEM = new Date('2026-12-04T02:30:00Z');

describe('diaCivilValido', () => {
  it('aceita AAAA-MM-DD que existe', () => {
    expect(diaCivilValido('2026-12-04', 'venceEm')).toBe('2026-12-04');
  });

  it('recusa data inexistente (30 de fevereiro) com a mensagem do campo, sem ecoar o valor', () => {
    expect(() => diaCivilValido('2026-02-30', 'venceEm')).toThrow(
      BadRequestException,
    );
    expect(() => diaCivilValido('2026-02-30', 'venceEm')).toThrow(
      'venceEm invalido',
    );
  });

  it('recusa formato fora de AAAA-MM-DD e valor que nao e texto', () => {
    expect(() => diaCivilValido('4/12/2026', 'ate')).toThrow('ate invalido');
    expect(() => diaCivilValido(20261204, 'ate')).toThrow('ate invalido');
  });
});

describe('tituloValido', () => {
  it('tira espacos nas pontas', () => {
    expect(tituloValido('  cobrar RG da Ana  ')).toBe('cobrar RG da Ana');
  });

  it('so espacos vira vazio: 400', () => {
    expect(() => tituloValido('   ')).toThrow(BadRequestException);
  });

  it('120 caracteres passam, 121 nao', () => {
    expect(tituloValido('x'.repeat(120))).toHaveLength(120);
    expect(() => tituloValido('x'.repeat(121))).toThrow(BadRequestException);
  });

  it('nao aceita valor que nao e texto', () => {
    expect(() => tituloValido(undefined)).toThrow(BadRequestException);
  });
});

describe('diaComoData', () => {
  it('vira meia-noite UTC do dia civil (como a coluna DATE)', () => {
    expect(diaComoData('2026-12-04').toISOString()).toBe(
      '2026-12-04T00:00:00.000Z',
    );
  });
});

describe('diasAteVencer (dias civis de Sao Paulo)', () => {
  it('hoje = 0, amanha = 1, ontem = -1', () => {
    expect(diasAteVencer('2026-12-04', MEIO_DIA_SP)).toBe(0);
    expect(diasAteVencer('2026-12-05', MEIO_DIA_SP)).toBe(1);
    expect(diasAteVencer('2026-12-03', MEIO_DIA_SP)).toBe(-1);
  });

  it('madrugada UTC que ainda e o dia anterior em SP conta pelo dia de SP', () => {
    expect(diasAteVencer('2026-12-03', MADRUGADA_UTC_EM_SP_E_ONTEM)).toBe(0);
  });
});

describe('tituloValido (mensagem)', () => {
  it('titulo grande demais e recusado sem ecoar o conteudo', () => {
    const longo = 'segredo-'.repeat(20);
    let mensagem = '';
    try {
      tituloValido(longo);
    } catch (e) {
      mensagem = (e as BadRequestException).message;
    }
    expect(mensagem).not.toBe('');
    expect(mensagem).not.toContain('segredo');
  });
});

describe('estaAtrasado', () => {
  it('aberto com vencimento antes de hoje e atrasado', () => {
    expect(estaAtrasado('2026-12-03', 'ABERTO', MEIO_DIA_SP)).toBe(true);
  });

  it('vence hoje nao e atrasado; vence amanha tambem nao', () => {
    expect(estaAtrasado('2026-12-04', 'ABERTO', MEIO_DIA_SP)).toBe(false);
    expect(estaAtrasado('2026-12-05', 'ABERTO', MEIO_DIA_SP)).toBe(false);
  });

  it('concluido nunca e atrasado, mesmo com vencimento passado', () => {
    expect(estaAtrasado('2026-11-01', 'CONCLUIDO', MEIO_DIA_SP)).toBe(false);
  });

  it('usa o dia de Sao Paulo, nao o de UTC: 02:30 UTC do dia 04 ainda e dia 03 em SP', () => {
    expect(
      estaAtrasado('2026-12-03', 'ABERTO', MADRUGADA_UTC_EM_SP_E_ONTEM),
    ).toBe(false);
    expect(
      estaAtrasado('2026-12-02', 'ABERTO', MADRUGADA_UTC_EM_SP_E_ONTEM),
    ).toBe(true);
  });
});
