import {
  corteJanelaTempo,
  corteSemAbrirLink,
  medianaDeDias,
  paresCompletos,
} from './tempo-admissao';

const DIA = 24 * 60 * 60 * 1000;
const AGORA = new Date('2026-12-09T15:00:00.000Z');
const cadastro = new Date('2026-12-01T12:00:00.000Z');

function par(dias: number) {
  return {
    criadoEm: cadastro,
    completaEm: new Date(cadastro.getTime() + dias * DIA),
  };
}

describe('medianaDeDias', () => {
  it('lista vazia: null', () => {
    expect(medianaDeDias([])).toBeNull();
  });

  it('um item: o proprio tempo', () => {
    expect(medianaDeDias([par(3)])).toBe(3);
  });

  it('quantidade par: media dos dois do meio', () => {
    expect(medianaDeDias([par(2), par(4)])).toBe(3);
  });

  it('quantidade impar: o do meio', () => {
    expect(medianaDeDias([par(1), par(5), par(2)])).toBe(2);
  });

  it('ordena antes de escolher o meio', () => {
    expect(medianaDeDias([par(9), par(1), par(4), par(2), par(8)])).toBe(4);
  });

  it('aceita dias fracionados', () => {
    expect(medianaDeDias([par(1.5)])).toBe(1.5);
  });

  it('arredonda para 1 casa decimal, meio para cima: 1,25 vira 1,3 e 1,15 vira 1,2 (comportamento aceito)', () => {
    expect(medianaDeDias([par(1 + 3 / 24)])).toBe(1.1);
    expect(medianaDeDias([par(1.25)])).toBe(1.3);
    expect(medianaDeDias([par(1 + 1 / 24)])).toBe(1);
    expect(medianaDeDias([par(1.15)])).toBe(1.2);
  });
});

describe('paresCompletos', () => {
  it('deixa de fora admissao sem completaEm', () => {
    const completa = { criadoEm: cadastro, completaEm: AGORA };
    expect(
      paresCompletos([completa, { criadoEm: cadastro, completaEm: null }]),
    ).toEqual([completa]);
  });
});

describe('cortes', () => {
  it('janela de tempo: 30 dias antes de agora', () => {
    expect(corteJanelaTempo(AGORA).toISOString()).toBe(
      new Date(AGORA.getTime() - 30 * DIA).toISOString(),
    );
  });

  it('sem abrir link: 3 dias antes de agora', () => {
    expect(corteSemAbrirLink(AGORA).toISOString()).toBe(
      new Date(AGORA.getTime() - 3 * DIA).toISOString(),
    );
  });
});
