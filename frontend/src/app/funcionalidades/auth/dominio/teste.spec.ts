import { describe, expect, it } from 'vitest';
import { diasRestantesDoTeste, textoDiasDoTeste } from './teste';

describe('diasRestantesDoTeste', () => {
  it('sem testeAte ou com data inválida não há aviso', () => {
    const agora = new Date('2026-12-19T15:00:00-03:00');
    expect(diasRestantesDoTeste(null, agora)).toBe(0);
    expect(diasRestantesDoTeste(undefined, agora)).toBe(0);
    expect(diasRestantesDoTeste('não é data', agora)).toBe(0);
  });

  it('prazo já passado vale zero', () => {
    const agora = new Date('2026-12-19T15:00:00-03:00');
    expect(diasRestantesDoTeste('2026-12-19T14:59:59-03:00', agora)).toBe(0);
  });

  it('vence hoje mais tarde conta como 1 dia', () => {
    const agora = new Date('2026-12-19T08:00:00-03:00');
    expect(diasRestantesDoTeste('2026-12-19T23:30:00-03:00', agora)).toBe(1);
  });

  it('conta dias civis de São Paulo, não horas corridas', () => {
    // 23:30 de sábado em São Paulo; o prazo cai 00:30 de domingo: falta 1 dia civil.
    const agora = new Date('2026-12-19T23:30:00-03:00');
    expect(diasRestantesDoTeste('2026-12-20T00:30:00-03:00', agora)).toBe(1);
    expect(diasRestantesDoTeste('2026-12-21T00:30:00-03:00', agora)).toBe(2);
  });

  it('o fuso do aparelho não muda a contagem', () => {
    // Mesmo instante, lido em UTC: 02:30Z de 19/12 é 23:30 de 18/12 em São Paulo.
    const agora = new Date('2026-12-19T02:30:00Z');
    expect(diasRestantesDoTeste('2026-12-19T03:30:00Z', agora)).toBe(1);
    expect(diasRestantesDoTeste('2026-12-22T02:00:00Z', agora)).toBe(3);
  });

  it('na virada do dia civil (23:59:59 para 00:00:00) o contador cai de um dia', () => {
    const prazo = '2026-12-22T18:00:00-03:00';
    expect(
      diasRestantesDoTeste(prazo, new Date('2026-12-19T23:59:59-03:00')),
    ).toBe(3);
    expect(
      diasRestantesDoTeste(prazo, new Date('2026-12-20T00:00:00-03:00')),
    ).toBe(2);
  });

  it('prazo em outro mês e ano usa dias civis corridos', () => {
    const agora = new Date('2026-12-30T10:00:00-03:00');
    expect(diasRestantesDoTeste('2027-01-02T10:00:00-03:00', agora)).toBe(3);
  });

  it('conta os dias restantes até o dia civil do prazo', () => {
    const agora = new Date('2026-12-19T10:00:00-03:00');
    expect(diasRestantesDoTeste('2026-12-22T18:00:00-03:00', agora)).toBe(3);
    expect(diasRestantesDoTeste('2026-12-28T18:00:00-03:00', agora)).toBe(9);
  });
});

describe('textoDiasDoTeste', () => {
  it('singular para 1 dia e plural para os demais', () => {
    expect(textoDiasDoTeste(1)).toBe('Falta 1 dia do seu teste grátis.');
    expect(textoDiasDoTeste(3)).toBe('Faltam 3 dias do seu teste grátis.');
  });
});
