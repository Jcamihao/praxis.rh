import { describe, expect, it } from 'vitest';
import { formaStatus, STATUS_OPCOES } from './status-admissao';

describe('formaStatus', () => {
  it('cada status tem uma forma diferente, além da cor', () => {
    const formas = STATUS_OPCOES.map((opcao) => formaStatus(opcao.valor));

    expect(formas).toEqual([
      'anel',
      'disco',
      'quadrado',
      'quadrado-duplo',
      'traco',
    ]);
    expect(new Set(formas).size).toBe(STATUS_OPCOES.length);
  });
});
