import { describe, expect, it } from 'vitest';
import {
  validarAjusteBanco,
  validarJornada,
  barraBanco,
  dataHojeExtenso,
  formatarDuracao,
  formatarSaldo,
  horaSaoPaulo,
  maiorAbsoluto,
  rotuloMes,
  somarMes,
  validarBatidas,
  mesAtualSaoPaulo,
} from './ponto';

describe('validarBatidas', () => {
  it('aceita entrada sozinha e dia completo em ordem', () => {
    expect(
      validarBatidas({
        entrada: '08:00',
        saidaIntervalo: null,
        retornoIntervalo: null,
        saida: null,
      }),
    ).toBeNull();
    expect(
      validarBatidas({
        entrada: '08:00',
        saidaIntervalo: '12:00',
        retornoIntervalo: '13:00',
        saida: '17:30',
      }),
    ).toBeNull();
  });

  it('exige as duas pontas do intervalo ou nenhuma', () => {
    expect(
      validarBatidas({
        entrada: '08:00',
        saidaIntervalo: '12:00',
        retornoIntervalo: null,
        saida: null,
      }),
    ).toContain('intervalo');
  });

  it('recusa ordem fora do lugar e hora inválida', () => {
    expect(
      validarBatidas({
        entrada: '17:00',
        saidaIntervalo: null,
        retornoIntervalo: null,
        saida: '08:00',
      }),
    ).toBe('Coloque as batidas em ordem de horário.');
    expect(
      validarBatidas({
        entrada: '25:00',
        saidaIntervalo: null,
        retornoIntervalo: null,
        saida: null,
      }),
    ).toBe('Use o formato de hora HH:MM.');
  });
});

describe('saldos e durações', () => {
  it('formata saldo com sinal e duração sem sinal', () => {
    expect(formatarSaldo(150)).toBe('+2h 30min');
    expect(formatarSaldo(-45)).toBe('−45min');
    expect(formatarSaldo(0)).toBe('0h');
    expect(formatarSaldo(null)).toBe('—');
    expect(formatarDuracao(452)).toBe('7h 32min');
    expect(formatarDuracao(480)).toBe('8h');
    expect(formatarDuracao(485)).toBe('8h 05min');
  });

  it('barra divergente: positivo à direita, negativo à esquerda, proporcional ao maior', () => {
    const maior = maiorAbsoluto([120, -60, 30]);
    expect(maior).toBe(120);
    expect(barraBanco(120, maior)).toEqual({ lado: 'direita', larguraPct: 50 });
    expect(barraBanco(-60, maior)).toEqual({
      lado: 'esquerda',
      larguraPct: 25,
    });
    expect(barraBanco(0, maior)).toEqual({ lado: null, larguraPct: 0 });
  });
});

describe('validações de ajuste e jornada', () => {
  it('ajuste de banco: minutos não zero, dentro de ±720, com motivo', () => {
    expect(
      validarAjusteBanco({ dia: '2026-12-02', minutos: 0, motivo: 'x' }),
    ).toContain('-720');
    expect(
      validarAjusteBanco({ dia: '2026-12-02', minutos: 721, motivo: 'x' }),
    ).toContain('-720');
    expect(
      validarAjusteBanco({ dia: '2026-12-02', minutos: -30, motivo: ' ' }),
    ).toBe('Informe o motivo.');
    expect(
      validarAjusteBanco({
        dia: '2026-12-02',
        minutos: -30,
        motivo: 'Compensação',
      }),
    ).toBeNull();
  });

  it('jornada: faixa de 60 a 720 e ao menos um dia útil', () => {
    const base = {
      entradaPrevista: '09:00',
      jornadaDiariaMin: 480,
      diasUteis: [1, 2, 3, 4, 5],
    };
    expect(validarJornada(base)).toBeNull();
    expect(validarJornada({ ...base, jornadaDiariaMin: 30 })).toContain(
      '60 a 720',
    );
    expect(validarJornada({ ...base, diasUteis: [] })).toBe(
      'Escolha pelo menos um dia útil.',
    );
  });
});

describe('datas de Ponto', () => {
  it('hoje por extenso e hora são de São Paulo, qualquer que seja o fuso de quem roda', () => {
    // 03/12 18:20 UTC = 03/12 15:20 em São Paulo, mas 04/12 03:20 em Tóquio.
    const agora = new Date('2026-12-03T18:20:00Z');
    expect(dataHojeExtenso(agora)).toBe('Quinta, 3 de dezembro');
    expect(horaSaoPaulo(agora)).toBe('15:20');
  });

  it('vira o dia de São Paulo mesmo em Tóquio já no dia seguinte', () => {
    // 04/12 01:00 UTC = 03/12 22:00 em São Paulo.
    expect(dataHojeExtenso(new Date('2026-12-04T01:00:00Z'))).toBe(
      'Quinta, 3 de dezembro',
    );
  });

  it('mês atual é o de São Paulo na virada de mês', () => {
    // 01/12 02:00 UTC = 30/11 23:00 em São Paulo.
    expect(mesAtualSaoPaulo(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
  });

  it('soma meses cruzando o ano e dá nome ao mês', () => {
    expect(somarMes('2026-12', 1)).toBe('2027-01');
    expect(somarMes('2027-01', -1)).toBe('2026-12');
    expect(rotuloMes('2026-12')).toBe('Dezembro de 2026');
  });
});
