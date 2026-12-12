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

  it('é estável e ignora espaços nas pontas', () => {
    expect(indiceCorAvatar('Camila Duarte')).toBe(
      indiceCorAvatar('  Camila Duarte '),
    );
  });

  it('segue o cálculo do protótipo (hash 31 sobre o nome)', () => {
    expect(indiceCorAvatar('Otávio Barros')).toBe(5);
    expect(indiceCorAvatar('Marcos Teixeira')).toBe(4);
    expect(indiceCorAvatar('Rafael Moura')).toBe(2);
  });

  it('nomes diferentes podem cair em cores diferentes', () => {
    const cores = new Set(
      ['Ana', 'Bia', 'Caio', 'Davi', 'Eva'].map(indiceCorAvatar),
    );
    expect(cores.size).toBeGreaterThan(1);
  });
});
