import { BadRequestException } from '@nestjs/common';
import {
  ateDia,
  classificarValidade,
  limiteDaValidade,
  somarAnosCivis,
  validadeValida,
} from './validade';

// Instantes fixos em UTC. Sao Paulo e UTC-3 (sem horario de verao desde 2019).
const ENVIO = new Date('2026-12-09T15:00:00Z'); // 12:00 em Sao Paulo
const AGORA = new Date('2026-12-09T15:00:00Z');

function erroDe(fn: () => unknown): string {
  try {
    fn();
  } catch (erro) {
    expect(erro).toBeInstanceOf(BadRequestException);
    return (erro as BadRequestException).message;
  }
  throw new Error('esperava erro');
}

describe('validadeValida', () => {
  it('aceita a validade igual ao dia do envio', () => {
    expect(validadeValida('2026-12-09', ENVIO, AGORA)).toBe('2026-12-09');
  });

  it('recusa a validade um dia antes do envio (400)', () => {
    expect(erroDe(() => validadeValida('2026-12-08', ENVIO, AGORA))).toBe(
      'validade anterior ao envio',
    );
  });

  it('aceita a validade no limite de 20 anos a partir de hoje', () => {
    expect(validadeValida('2046-12-09', ENVIO, AGORA)).toBe('2046-12-09');
  });

  it('recusa a validade um dia alem do limite de 20 anos (400)', () => {
    expect(erroDe(() => validadeValida('2046-12-10', ENVIO, AGORA))).toBe(
      'validade alem de 20 anos',
    );
  });

  it('recusa data que nao existe no calendario (30/02)', () => {
    expect(erroDe(() => validadeValida('2026-02-30', ENVIO, AGORA))).toBe(
      'validade invalida',
    );
  });

  it('recusa formato que nao e AAAA-MM-DD', () => {
    expect(erroDe(() => validadeValida('09/12/2026', ENVIO, AGORA))).toBe(
      'validade invalida',
    );
  });

  it('o dia do envio conta em Sao Paulo: envio 02:00Z (23:00 de 08/12) aceita 08/12', () => {
    const envioMadrugada = new Date('2026-12-09T02:00:00Z');
    expect(validadeValida('2026-12-08', envioMadrugada, AGORA)).toBe(
      '2026-12-08',
    );
    expect(
      erroDe(() => validadeValida('2026-12-07', envioMadrugada, AGORA)),
    ).toBe('validade anterior ao envio');
  });
});

describe('somarAnosCivis e limiteDaValidade', () => {
  it('soma anos mantendo mes e dia', () => {
    expect(somarAnosCivis('2026-12-09', 20)).toBe('2046-12-09');
  });

  it('29/02 somado a anos nao bissextos vira 28/02', () => {
    expect(somarAnosCivis('2000-02-29', 1)).toBe('2001-02-28');
  });

  it('29/02 somado 20 anos cai em 29/02 quando o alvo e bissexto', () => {
    expect(somarAnosCivis('2008-02-29', 20)).toBe('2028-02-29');
  });

  it('limite de 20 anos usa o dia de hoje em Sao Paulo', () => {
    expect(limiteDaValidade(new Date('2026-12-09T02:00:00Z'))).toBe(
      '2046-12-08',
    );
    expect(limiteDaValidade(new Date('2026-12-09T03:00:00Z'))).toBe(
      '2046-12-09',
    );
  });
});

describe('classificarValidade', () => {
  it('-1 dia = VENCIDO', () => {
    expect(classificarValidade('2026-12-08', AGORA)).toEqual({
      diasRestantes: -1,
      situacao: 'VENCIDO',
    });
  });

  it('0 dia = VENCE_HOJE', () => {
    expect(classificarValidade('2026-12-09', AGORA)).toEqual({
      diasRestantes: 0,
      situacao: 'VENCE_HOJE',
    });
  });

  it('+1 dia = A_VENCER', () => {
    expect(classificarValidade('2026-12-10', AGORA)).toEqual({
      diasRestantes: 1,
      situacao: 'A_VENCER',
    });
  });

  it('virada de dia em Sao Paulo: 02:00Z ainda e 08/12, 03:00Z ja e 09/12', () => {
    expect(
      classificarValidade('2026-12-08', new Date('2026-12-09T02:00:00Z')),
    ).toEqual({ diasRestantes: 0, situacao: 'VENCE_HOJE' });
    expect(
      classificarValidade('2026-12-08', new Date('2026-12-09T03:00:00Z')),
    ).toEqual({ diasRestantes: -1, situacao: 'VENCIDO' });
  });
});

describe('ateDia', () => {
  it('devolve o dia civil de hoje mais N dias, em Sao Paulo', () => {
    expect(ateDia(AGORA, 30)).toBe('2027-01-08');
  });

  it('virada: 02:00Z soma a partir de 08/12', () => {
    expect(ateDia(new Date('2026-12-09T02:00:00Z'), 1)).toBe('2026-12-09');
  });
});
