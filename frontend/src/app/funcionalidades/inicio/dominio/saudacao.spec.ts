import { describe, expect, it } from 'vitest';
import { dataPorExtenso, saudacao } from './saudacao';

describe('saudacao', () => {
  it('usa a hora de São Paulo, não a do UTC', () => {
    // 2026-12-05 11:30 em São Paulo (14:30 UTC): bom dia.
    expect(saudacao(new Date('2026-12-05T14:30:00Z'))).toBe('Bom dia');
    // 02:30 UTC é 23:30 do dia 4 em São Paulo: boa noite.
    expect(saudacao(new Date('2026-12-05T02:30:00Z'))).toBe('Boa noite');
  });

  it('não muda com o fuso de Tóquio', () => {
    // 15:00 em Tóquio (06:00 UTC) é 03:00 em São Paulo: boa noite.
    expect(saudacao(new Date('2026-12-05T06:00:00Z'))).toBe('Boa noite');
  });

  it('marca a tarde a partir de 12h de São Paulo', () => {
    expect(saudacao(new Date('2026-12-05T15:00:00Z'))).toBe('Boa tarde');
  });
});

describe('dataPorExtenso', () => {
  it('monta dia da semana sem "-feira" e dia com mês, em São Paulo', () => {
    // 2026-12-03 é quinta-feira; 12:00 UTC ainda é 09:00 em São Paulo.
    expect(dataPorExtenso(new Date('2026-12-03T12:00:00Z'))).toBe(
      'Quinta, 3 de dezembro.',
    );
  });

  it('usa o dia de São Paulo na virada da meia-noite UTC', () => {
    // 02:30 UTC de 4 de dezembro ainda é 3 de dezembro em São Paulo.
    expect(dataPorExtenso(new Date('2026-12-04T02:30:00Z'))).toBe(
      'Quinta, 3 de dezembro.',
    );
  });
});
