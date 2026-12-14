import { feriadosDoPrazo, feriadosNacionais } from './feriados-nacionais';
import { prazoEnvioCat } from './prazo-cat';

describe('feriadosNacionais', () => {
  it('traz os 9 fixos e a Sexta-feira Santa', () => {
    const f = feriadosNacionais(2026);
    expect(f).toHaveLength(10);
    for (const d of [
      '2026-01-01',
      '2026-04-21',
      '2026-05-01',
      '2026-09-07',
      '2026-10-12',
      '2026-11-02',
      '2026-11-15',
      '2026-11-20',
      '2026-12-25',
    ]) {
      expect(f).toContain(d);
    }
  });

  it.each([
    [2024, '2024-03-29'],
    [2025, '2025-04-18'],
    [2026, '2026-04-03'],
    [2027, '2027-03-26'],
    [2038, '2038-04-23'],
  ])('Sexta-feira Santa de %i e %s', (ano, esperado) => {
    expect(feriadosNacionais(ano)).toContain(esperado);
  });
});

describe('feriadosDoPrazo', () => {
  it('inclui o ano seguinte e os dias do escritorio', () => {
    const f = feriadosDoPrazo('2026-12-31', ['2027-02-10']);
    expect(f).toContain('2027-01-01');
    expect(f).toContain('2027-02-10');
  });
});

describe('prazoEnvioCat', () => {
  it('pula feriado nacional: sexta 04/09/2026 vai para terca 08/09 (07/09 e feriado)', () => {
    expect(prazoEnvioCat('2026-09-04', [])).toBe('2026-09-08');
  });

  it('pula Sexta-feira Santa: quinta 02/04/2026 vai para segunda 06/04', () => {
    expect(prazoEnvioCat('2026-04-02', [])).toBe('2026-04-06');
  });

  it('pula Natal e Ano Novo na virada: 24/12/2026 vai para 28/12', () => {
    expect(prazoEnvioCat('2026-12-24', [])).toBe('2026-12-28');
    expect(prazoEnvioCat('2026-12-31', [])).toBe('2027-01-04');
  });

  it('pula dia nao util do escritorio', () => {
    expect(prazoEnvioCat('2026-12-07', ['2026-12-08'])).toBe('2026-12-09');
  });

  it('feriado na propria ocorrencia nao muda o prazo (e o dia seguinte que conta)', () => {
    expect(prazoEnvioCat('2026-12-25', [])).toBe('2026-12-28');
  });

  it('sem feriado, igual ao dia util simples', () => {
    expect(prazoEnvioCat('2026-12-09', [])).toBe('2026-12-10');
  });
});
