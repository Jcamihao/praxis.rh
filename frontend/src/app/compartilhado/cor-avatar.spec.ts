import { describe, expect, it } from 'vitest';
import { indiceCorAvatar } from './cor-avatar';

describe('indiceCorAvatar', () => {
  it('devolve sempre um índice de 1 a 5', () => {
    for (const nome of ['', 'Ana', 'Bruno Carvalho', 'Zé', 'Otávio Lima']) {
      const indice = indiceCorAvatar(nome);
      expect(indice).toBeGreaterThanOrEqual(1);
      expect(indice).toBeLessThanOrEqual(5);
    }
  });

  it('é estável e ignora caixa e espaços nas pontas', () => {
    expect(indiceCorAvatar('Camila Duarte')).toBe(
      indiceCorAvatar('  camila duarte '),
    );
  });

  it('nomes diferentes podem cair em cores diferentes', () => {
    const cores = new Set(
      ['Ana', 'Bia', 'Caio', 'Davi', 'Eva'].map(indiceCorAvatar),
    );
    expect(cores.size).toBeGreaterThan(1);
  });
});
