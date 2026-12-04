import { describe, expect, it } from 'vitest';
import { dataInicioValida } from './data-inicio';
import { estaAberta, rotuloStatus, STATUS_OPCOES } from './status-admissao';

describe('dataInicioValida', () => {
  it('aceita data real em AAAA-MM-DD', () => {
    expect(dataInicioValida('2026-12-15')).toBe(true);
  });

  it('aceita 29 de fevereiro em ano bissexto e reprova em ano comum', () => {
    expect(dataInicioValida('2028-02-29')).toBe(true);
    expect(dataInicioValida('2026-02-29')).toBe(false);
  });

  it('reprova formato errado, mês ou dia inexistente', () => {
    expect(dataInicioValida('2026-13-01')).toBe(false);
    expect(dataInicioValida('2026-04-31')).toBe(false);
    expect(dataInicioValida('2026-02-30')).toBe(false);
    expect(dataInicioValida('15/12/2026')).toBe(false);
    expect(dataInicioValida('2026-12')).toBe(false);
    expect(dataInicioValida('')).toBe(false);
  });
});

describe('status de admissão', () => {
  it('tem os quatro estados com rótulo em português (TELAS-R1 1.2)', () => {
    expect(STATUS_OPCOES.map((opcao) => opcao.rotulo)).toEqual([
      'Aguardando candidato',
      'Em conferência',
      'Completa',
      'Exportada',
      'Cancelada',
    ]);
    expect(rotuloStatus('EM_CONFERENCIA')).toBe('Em conferência');
  });

  it('aberta é aguardando ou em conferência', () => {
    expect(estaAberta('AGUARDANDO_CANDIDATO')).toBe(true);
    expect(estaAberta('EM_CONFERENCIA')).toBe(true);
    expect(estaAberta('COMPLETA')).toBe(false);
    expect(estaAberta('CANCELADA')).toBe(false);
  });

  it('reprova data sem zero à esquerda no mês ou no dia', () => {
    expect(dataInicioValida('26-1-5')).toBe(false);
    expect(dataInicioValida('2026-1-5')).toBe(false);
  });
});
