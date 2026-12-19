import { describe, expect, it } from 'vitest';
import { LeituraSequencial } from './leitura-sequencial';

describe('LeituraSequencial', () => {
  it('só a última leitura iniciada é vigente', () => {
    const leitura = new LeituraSequencial();
    const primeira = leitura.iniciar();
    const segunda = leitura.iniciar();
    expect(leitura.vigente(primeira)).toBe(false);
    expect(leitura.vigente(segunda)).toBe(true);
  });

  it('marca de antes de qualquer leitura não é vigente', () => {
    const leitura = new LeituraSequencial();
    expect(leitura.vigente(0)).toBe(false);
  });
});
