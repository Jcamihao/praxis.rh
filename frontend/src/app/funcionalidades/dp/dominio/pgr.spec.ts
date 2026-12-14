import { describe, expect, it } from 'vitest';
import { dataDeAtualizacaoPgr, rotuloCargoPgr } from './pgr';

describe('pgr', () => {
  it('sem cargo vale para todos os cargos', () => {
    expect(rotuloCargoPgr(null)).toBe('Todos os cargos');
    expect(rotuloCargoPgr('Padeiro')).toBe('Padeiro');
  });

  it('mostra só o dia da atualização, dd/mm/aaaa', () => {
    expect(dataDeAtualizacaoPgr('2026-12-01T12:00:00.000Z')).toBe('01/12/2026');
  });
});
