import { describe, expect, it } from 'vitest';
import { valorOuPendente } from './admissao-detalhe';

describe('valorOuPendente', () => {
  it('campo vazio ou só com espaços vira "Ainda não preenchido"', () => {
    expect(valorOuPendente(null)).toBe('Ainda não preenchido');
    expect(valorOuPendente('   ')).toBe('Ainda não preenchido');
  });

  it('campo preenchido volta como está', () => {
    expect(valorOuPendente('52998224725')).toBe('52998224725');
  });
});
