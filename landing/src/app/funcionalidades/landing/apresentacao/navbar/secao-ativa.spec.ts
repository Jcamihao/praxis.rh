import { describe, expect, it } from 'vitest';
import { secaoAtivaPorTopo } from './secao-ativa';

const SECOES = [
  { id: 'a', topo: 500 },
  { id: 'b', topo: 1500 },
  { id: 'c', topo: 2500 },
];

describe('secaoAtivaPorTopo', () => {
  it('devolve null acima da primeira seção', () => {
    expect(secaoAtivaPorTopo(SECOES, 300)).toBeNull();
  });

  it('marca a seção cujo topo está exatamente na linha', () => {
    expect(secaoAtivaPorTopo(SECOES, 500)).toBe('a');
  });

  it('com duas seções passadas, vence a última', () => {
    expect(secaoAtivaPorTopo(SECOES, 1600)).toBe('b');
  });

  it('volta para a anterior e depois para null ao rolar para cima', () => {
    expect(
      secaoAtivaPorTopo(
        SECOES.map((s) => ({ ...s, topo: s.topo + 400 })),
        300,
      ),
    ).toBeNull();
    expect(
      secaoAtivaPorTopo(
        SECOES.map((s) => ({ ...s, topo: s.topo - 1300 })),
        300,
      ),
    ).toBe('b');
    expect(
      secaoAtivaPorTopo(
        SECOES.map((s) => ({ ...s, topo: s.topo - 200 })),
        300,
      ),
    ).toBe('a');
  });

  it('no fim da página marca a última seção da lista', () => {
    expect(secaoAtivaPorTopo(SECOES, 300, true)).toBe('c');
  });

  it('no salto por âncora marca o destino mesmo pulando seções', () => {
    const aposSalto = SECOES.map((s) => ({ ...s, topo: s.topo - 2300 }));
    expect(secaoAtivaPorTopo(aposSalto, 300)).toBe('c');
  });

  it('lista vazia devolve null', () => {
    expect(secaoAtivaPorTopo([], 300)).toBeNull();
    expect(secaoAtivaPorTopo([], 300, true)).toBeNull();
  });
});
