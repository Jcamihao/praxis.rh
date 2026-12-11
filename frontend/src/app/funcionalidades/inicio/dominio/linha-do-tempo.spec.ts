import { describe, expect, it } from 'vitest';
import type { ChegadaInicio } from './inicio';
import { minutosDoDia, montarLinhaDoTempo } from './linha-do-tempo';

const chegada = (
  vinculoId: string,
  entrada: string,
  atrasado = false,
): ChegadaInicio => ({
  vinculoId,
  nome: vinculoId,
  iniciais: vinculoId.slice(0, 2).toUpperCase(),
  entrada,
  atrasado,
});

describe('montarLinhaDoTempo', () => {
  it('usa a janela de 07:45 a 10:00 com quatro marcas', () => {
    const linha = montarLinhaDoTempo([
      chegada('a', '07:45'),
      chegada('b', '10:00'),
    ]);
    expect(linha.marcas.map((m) => m.rotulo)).toEqual([
      '07:45',
      '08:30',
      '09:15',
      '10:00',
    ]);
    expect(linha.entradas.map((e) => e.esquerdaPct)).toEqual([0, 100]);
  });

  it('marca o limite das 09:00 na posição proporcional da janela', () => {
    const linha = montarLinhaDoTempo([chegada('a', '08:00')]);
    // 75 min de 135: 55,6%
    expect(linha.limite.rotulo).toBe('09:00');
    expect(linha.limite.esquerdaPct).toBeCloseTo(55.56, 1);
  });

  it('acompanha o limite quando a janela é ampliada', () => {
    const linha = montarLinhaDoTempo([chegada('a', '07:20')]);
    // janela 07:15 a 10:00: 105 min de 165
    expect(linha.limite.esquerdaPct).toBeCloseTo(63.64, 1);
  });

  it('põe cada entrada na posição proporcional ao horário', () => {
    const linha = montarLinhaDoTempo([chegada('a', '08:52')]);
    // 67 min de 135: 49,6%
    expect(linha.entradas[0].esquerdaPct).toBeCloseTo(49.63, 1);
  });

  it('amplia a janela em múltiplos de 15 min quando alguém entra fora dela', () => {
    const linha = montarLinhaDoTempo([
      chegada('a', '07:20'),
      chegada('b', '10:40'),
    ]);
    expect(linha.marcas[0].rotulo).toBe('07:15');
    expect(linha.marcas[3].rotulo).toBe('10:45');
  });

  it('ordena por horário e espalha entradas próximas em faixas diferentes', () => {
    const linha = montarLinhaDoTempo([
      chegada('c', '08:03'),
      chegada('a', '08:00'),
      chegada('b', '08:01'),
    ]);
    expect(linha.entradas.map((e) => e.chegada.vinculoId)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(new Set(linha.entradas.map((e) => e.topoPx)).size).toBe(3);
  });

  it('entradas distantes ficam na mesma faixa', () => {
    const linha = montarLinhaDoTempo([
      chegada('a', '08:00'),
      chegada('b', '09:30'),
    ]);
    expect(linha.entradas[0].topoPx).toBe(linha.entradas[1].topoPx);
  });

  it('sem chegadas devolve só a escala', () => {
    const linha = montarLinhaDoTempo([]);
    expect(linha.entradas).toEqual([]);
    expect(linha.marcas).toHaveLength(4);
  });
});

describe('minutosDoDia', () => {
  it('converte HH:MM em minutos desde 00:00', () => {
    expect(minutosDoDia('09:05')).toBe(545);
  });
});
