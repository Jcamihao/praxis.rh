import { describe, expect, it } from 'vitest';
import {
  pilulaDoDocumento,
  pilulaDoPiorCaso,
  resumoContagemVencimento,
} from './documentos-vencendo';

describe('pilulaDoDocumento', () => {
  it('vencido vira "Vencido"; a vencer mostra o limite do filtro', () => {
    expect(pilulaDoDocumento({ situacao: 'VENCIDO' }, 30)).toEqual({
      rotulo: 'Vencido',
      tom: 'rosa',
    });
    expect(pilulaDoDocumento({ situacao: 'A_VENCER' }, 30).rotulo).toBe(
      'Vence em até 30 dias',
    );
    expect(pilulaDoDocumento({ situacao: 'VENCE_HOJE' }, 15).rotulo).toBe(
      'Vence em até 15 dias',
    );
  });
});

describe('pilulaDoPiorCaso (perfil da pessoa)', () => {
  it('vencido ganha de a vencer', () => {
    expect(pilulaDoPiorCaso({ vencidos: 1, aVencer30: 2 })?.rotulo).toBe(
      'Vencido',
    );
  });

  it('só a vencer mostra a pílula de 30 dias', () => {
    expect(pilulaDoPiorCaso({ vencidos: 0, aVencer30: 1 })?.rotulo).toBe(
      'Vence em até 30 dias',
    );
  });

  it('sem documento vencendo não há pílula', () => {
    expect(pilulaDoPiorCaso({ vencidos: 0, aVencer30: 0 })).toBeNull();
  });
});

describe('resumoContagemVencimento', () => {
  it('usa singular e plural certos', () => {
    expect(resumoContagemVencimento({ vencidos: 0, aVencer30: 1 })).toBe(
      '0 vencidos · 1 vence em até 30 dias',
    );
    expect(resumoContagemVencimento({ vencidos: 1, aVencer30: 0 })).toBe(
      '1 vencido · 0 vencem em até 30 dias',
    );
  });
});
