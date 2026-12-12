import { describe, expect, it } from 'vitest';
import { codigoDoRotulo, rotuloTipo } from './rotulos-documento';

describe('rótulos de tipo de documento', () => {
  it('rótulos dos tipos padrão (CONTRATO-R1 2.3) e código cru nos demais', () => {
    expect(rotuloTipo('COMPROVANTE_RESIDENCIA')).toBe(
      'Comprovante de residência',
    );
    expect(rotuloTipo('CTPS')).toBe('Carteira de trabalho (CTPS)');
    expect(rotuloTipo('CONTRATO_ASSINADO')).toBe('Contrato_assinado');
    expect(rotuloTipo('COMPROVANTE_ENDERECO')).toBe('Comprovante_endereco');
    expect(rotuloTipo('')).toBe('');
  });

  it('codigoDoRotulo devolve o código do rótulo padrão e null fora dele', () => {
    expect(codigoDoRotulo('Comprovante de residência')).toBe(
      'COMPROVANTE_RESIDENCIA',
    );
    expect(codigoDoRotulo('  CPF  ')).toBe('CPF');
    expect(codigoDoRotulo('Acordo salarial')).toBeNull();
    expect(codigoDoRotulo('  ')).toBeNull();
  });
});
