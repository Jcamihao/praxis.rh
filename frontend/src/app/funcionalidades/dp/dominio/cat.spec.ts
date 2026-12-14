import { describe, expect, it } from 'vitest';
import { ocorrenciaDaCat, rotuloEstadoCat } from './cat';

describe('cat', () => {
  it('mostra a ocorrência como dd/mm/aaaa hh:mm, sem converter fuso', () => {
    expect(ocorrenciaDaCat('2026-12-11T08:40:00.000Z')).toBe(
      '11/12/2026 08:40',
    );
    expect(ocorrenciaDaCat('2026-12-11T08:40')).toBe('11/12/2026 08:40');
  });

  it('valor fora do formato vira vazio', () => {
    expect(ocorrenciaDaCat('lixo')).toBe('');
  });

  it('em aberto enquanto não há data de envio', () => {
    expect(rotuloEstadoCat({ enviadoEm: null })).toBe('Em aberto');
    expect(rotuloEstadoCat({ enviadoEm: '2026-12-12' })).toBe('Enviada');
  });
});
