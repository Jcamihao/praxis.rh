import { describe, expect, it } from 'vitest';
import { rotuloTipoAusencia } from './rotulo-tipo-ausencia';

describe('rotuloTipoAusencia', () => {
  it('traduz os tipos do contrato', () => {
    expect(rotuloTipoAusencia('FERIAS')).toBe('Férias');
    expect(rotuloTipoAusencia('ATESTADO')).toBe('Atestado');
  });

  it('devolve o tipo desconhecido sem mudar', () => {
    expect(rotuloTipoAusencia('NOVO')).toBe('NOVO');
  });
});
