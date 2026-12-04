import { describe, expect, it } from 'vitest';
import { pluralizar } from './plural';

describe('pluralizar', () => {
  it('singular só para exatamente 1', () => {
    expect(pluralizar(1, 'link gerado', 'links gerados')).toBe('1 link gerado');
    expect(pluralizar(1, 'dia', 'dias')).toBe('1 dia');
  });

  it('plural para zero e para mais de 1', () => {
    expect(pluralizar(0, 'link gerado', 'links gerados')).toBe(
      '0 links gerados',
    );
    expect(pluralizar(2, 'dia', 'dias')).toBe('2 dias');
  });
});
