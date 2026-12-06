import { describe, expect, it } from 'vitest';
import type { MesPonto } from './ponto';
import {
  chipsParaDiasUteis,
  diasDoMes,
  diasUteisParaChips,
  errosAjusteBanco,
  errosBatidas,
  errosFeriado,
  errosJornada,
  mascararHora,
  minutosDoAjuste,
  montarLinhasMes,
  resumoJornada,
  textoHoras,
} from './mes-ponto';

const mes: MesPonto = {
  dias: [
    {
      vinculoId: 'v1',
      dia: '2026-11-04',
      entrada: '08:58',
      saidaIntervalo: '12:04',
      retornoIntervalo: '13:05',
      saida: '18:09',
      atrasoMin: 0,
      trabalhadoMin: 490,
      origem: 'MANUAL',
      observacao: null,
      atualizadoEm: '2026-11-04T21:00:00Z',
    },
  ],
  trabalhadoMin: 490,
  saldoMesMin: 10,
  saldoBancoMin: 130,
  pendencias: ['2026-11-11'],
};
const jornada = {
  entradaPrevista: '09:00',
  jornadaDiariaMin: 480,
  diasUteis: [1, 2, 3, 4, 5],
};

describe('mes-ponto', () => {
  it('lista todos os dias do mês', () => {
    expect(diasDoMes('2026-11')).toHaveLength(30);
    expect(diasDoMes('2028-02')).toHaveLength(29);
  });

  it('classifica cada dia: batidas, pendência, folga e feriado', () => {
    const linhas = montarLinhasMes('2026-11', {
      mes,
      jornada,
      feriados: [{ id: 'f1', dia: '2026-11-02', nome: 'Finados' }],
    });
    const por = (dia: string) => linhas.find((l) => l.dia === dia);
    expect(por('2026-11-04')).toMatchObject({
      tipo: 'ok',
      numero: '04',
      semana: 'qua',
      horas: '8h 10min',
      batidas: ['08:58', '12:04', '13:05', '18:09'],
    });
    expect(por('2026-11-11')).toMatchObject({
      tipo: 'pendente',
      rotulo: 'Sem registro',
      batidas: null,
      horas: '—',
    });
    expect(por('2026-11-07')).toMatchObject({ tipo: 'folga', rotulo: 'Folga' });
    expect(por('2026-11-02')).toMatchObject({
      tipo: 'feriado',
      rotulo: 'Feriado · Finados',
    });
    expect(por('2026-11-12')).toMatchObject({
      tipo: 'ok',
      batidas: null,
      rotulo: '',
    });
  });

  it('converte dias úteis da API (domingo = 0) para os chips de segunda a domingo e volta', () => {
    expect(diasUteisParaChips([1, 2, 3, 4, 5])).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(diasUteisParaChips([0, 6])).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(
      chipsParaDiasUteis([true, false, false, false, false, true, true]),
    ).toEqual([0, 1, 6]);
  });

  it('formata horas e o resumo da jornada', () => {
    expect(textoHoras(480)).toBe('8 h');
    expect(textoHoras(450)).toBe('7 h 30 min');
    expect(resumoJornada(5, 480)).toBe('5 dias · 40 h por semana');
    expect(resumoJornada(1, 480)).toBe('1 dia · 8 h por semana');
    expect(resumoJornada(0, 480)).toBe('');
    expect(mascararHora('0930')).toBe('09:30');
  });

  it('valida o ajuste de banco com as frases do design', () => {
    const base = {
      dia: '14/11/2026',
      sinal: '+' as const,
      horas: '2',
      minutos: '',
      motivo: 'Plantão',
    };
    expect(errosAjusteBanco(base)).toEqual({});
    expect(minutosDoAjuste({ ...base, sinal: '-', minutos: '30' })).toBe(-150);
    expect(errosAjusteBanco({ ...base, dia: '31/02/2026' }).dia).toBe(
      'Data inválida. Use dd/mm/aaaa.',
    );
    expect(errosAjusteBanco({ ...base, horas: '', minutos: '' }).horas).toBe(
      'Informe horas ou minutos.',
    );
    expect(
      errosAjusteBanco({ ...base, horas: '12', minutos: '30' }).horas,
    ).toBe('O ajuste vai até 12 horas. Diminua o valor.');
    expect(errosAjusteBanco({ ...base, minutos: '75' }).minutos).toBe(
      'Minutos vão de 0 a 59.',
    );
    expect(errosAjusteBanco({ ...base, motivo: ' ' }).motivo).toBe(
      'Escreva o motivo.',
    );
  });

  it('valida as batidas: formato e ordem', () => {
    const ok = {
      entrada: '08:00',
      saidaIntervalo: '12:00',
      retorno: '13:00',
      saida: '17:00',
    };
    expect(errosBatidas(ok)).toEqual({});
    expect(errosBatidas({ ...ok, retorno: '' }).retorno).toBe(
      'Horário inválido. Use HH:MM.',
    );
    expect(errosBatidas({ ...ok, retorno: '11:00' }).ordem).toContain(
      'em ordem',
    );
  });

  it('valida a jornada e o feriado', () => {
    expect(errosJornada('25:00', 0)).toEqual({
      entrada: 'Horário inválido. Use HH:MM.',
      dias: 'Escolha pelo menos um dia útil.',
    });
    expect(errosJornada('09:00', 5)).toEqual({});
    const existentes = [{ id: 'f1', dia: '2026-12-25', nome: 'Natal' }];
    expect(errosFeriado({ dia: '', nome: '' }, existentes)).toEqual({
      dia: 'Informe a data.',
      nome: 'Escreva o nome do feriado.',
    });
    expect(
      errosFeriado({ dia: '25/12/2026', nome: 'x' }, existentes).dia,
    ).toContain('Já existe feriado');
    expect(errosFeriado({ dia: '26/12/2026', nome: 'x' }, existentes)).toEqual(
      {},
    );
  });
});
