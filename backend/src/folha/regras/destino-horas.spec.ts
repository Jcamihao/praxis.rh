import { destinoDasHoras, type EntradaDestinoHoras } from './destino-horas';

const base = (
  extra: Partial<EntradaDestinoHoras> = {},
): EntradaDestinoHoras => ({
  extrasMin: 600,
  saldoBancoMin: 0,
  tetoMin: 480,
  usaBanco: false,
  ...extra,
});

// mulberry32: PRNG de 32 bits com Math.imul, sem estourar 2^53. Semente fixa: casos reprodutiveis.
function mulberry32(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function casos(quantidade: number): EntradaDestinoHoras[] {
  const sortear = mulberry32(20261216);
  const inteiro = (limite: number) => Math.floor(sortear() * limite);
  return Array.from({ length: quantidade }, () => {
    const sorteio = sortear();
    const saldoBancoMin =
      sorteio < 0.2 ? 0 : sorteio < 0.5 ? inteiro(801) : -inteiro(801);
    const tetoSorteio = sortear();
    const tetoMin =
      tetoSorteio < 0.34 ? null : tetoSorteio < 0.42 ? 0 : inteiro(900);
    return {
      extrasMin: sortear() < 0.1 ? 0 : inteiro(1500),
      saldoBancoMin,
      tetoMin,
      usaBanco: sortear() < 0.5,
    };
  });
}

describe('destinoDasHoras', () => {
  it('sem banco: acima do teto vira excedente, o resto e a pagar', () => {
    expect(destinoDasHoras(base())).toEqual({
      compensadasMin: 0,
      aPagarMin: 480,
      excedentesMin: 120,
    });
  });

  it('sem banco ignora o saldo devedor (flag desligada nao compensa)', () => {
    expect(
      destinoDasHoras(base({ usaBanco: false, saldoBancoMin: -200 })),
    ).toEqual({ compensadasMin: 0, aPagarMin: 480, excedentesMin: 120 });
  });

  it('com banco e saldo anterior -250, HE 150: compensa 150 (nao o saldo final -100)', () => {
    expect(
      destinoDasHoras(
        base({
          extrasMin: 150,
          usaBanco: true,
          saldoBancoMin: -250,
          tetoMin: null,
        }),
      ),
    ).toEqual({ compensadasMin: 150, aPagarMin: 0, excedentesMin: 0 });
  });

  it('com banco e saldo devedor de 200: compensa 200 e paga o resto ate o teto', () => {
    expect(
      destinoDasHoras(base({ usaBanco: true, saldoBancoMin: -200 })),
    ).toEqual({ compensadasMin: 200, aPagarMin: 400, excedentesMin: 0 });
  });

  it('saldo credor (positivo) nao compensa nada', () => {
    expect(
      destinoDasHoras(base({ usaBanco: true, saldoBancoMin: 300 }))
        .compensadasMin,
    ).toBe(0);
  });

  it('saldo devedor maior que as extras: compensa so as extras', () => {
    expect(
      destinoDasHoras(base({ usaBanco: true, saldoBancoMin: -9000 })),
    ).toEqual({ compensadasMin: 600, aPagarMin: 0, excedentesMin: 0 });
  });

  it('teto nulo: nenhum excedente', () => {
    expect(destinoDasHoras(base({ tetoMin: null })).excedentesMin).toBe(0);
  });

  it('teto zero com banco: tudo que nao compensa vira excedente', () => {
    expect(
      destinoDasHoras(
        base({ tetoMin: 0, usaBanco: true, saldoBancoMin: -100 }),
      ),
    ).toEqual({ compensadasMin: 100, aPagarMin: 0, excedentesMin: 500 });
  });

  it('sem extras: tudo zero', () => {
    expect(
      destinoDasHoras(
        base({ extrasMin: 0, usaBanco: true, saldoBancoMin: -50 }),
      ),
    ).toEqual({ compensadasMin: 0, aPagarMin: 0, excedentesMin: 0 });
  });

  it.each([
    ['extras negativas', { extrasMin: -1 }],
    ['extras NaN', { extrasMin: NaN }],
    ['extras infinitas', { extrasMin: Infinity }],
    ['saldo NaN', { saldoBancoMin: NaN }],
    ['teto negativo', { tetoMin: -5 }],
    ['teto infinito', { tetoMin: Infinity }],
  ])('entrada invalida (%s) lanca RangeError', (_, extra) => {
    expect(() => destinoDasHoras(base(extra))).toThrow(RangeError);
  });

  it('propriedade (100 casos): as tres faixas somam as extras, sem negativo, com cobertura de cada ramo', () => {
    const contagem = {
      usaBanco: 0,
      extrasZero: 0,
      tetoNulo: 0,
      tetoZero: 0,
      saldoZero: 0,
      devidoMaiorQueExtras: 0,
      saldoPositivo: 0,
    };
    for (const entrada of casos(100)) {
      const d = destinoDasHoras(entrada);
      expect(d.compensadasMin + d.aPagarMin + d.excedentesMin).toBe(
        entrada.extrasMin,
      );
      expect(
        Math.min(d.compensadasMin, d.aPagarMin, d.excedentesMin),
      ).toBeGreaterThanOrEqual(0);
      expect(d.compensadasMin).toBeLessThanOrEqual(
        Math.max(0, -entrada.saldoBancoMin),
      );
      contagem.usaBanco += entrada.usaBanco ? 1 : 0;
      contagem.extrasZero += entrada.extrasMin === 0 ? 1 : 0;
      contagem.tetoNulo += entrada.tetoMin === null ? 1 : 0;
      contagem.tetoZero += entrada.tetoMin === 0 ? 1 : 0;
      contagem.saldoZero += entrada.saldoBancoMin === 0 ? 1 : 0;
      contagem.devidoMaiorQueExtras +=
        -entrada.saldoBancoMin > entrada.extrasMin ? 1 : 0;
      contagem.saldoPositivo += entrada.saldoBancoMin > 0 ? 1 : 0;
    }
    expect(contagem.usaBanco).toBeGreaterThanOrEqual(25);
    expect(contagem.extrasZero).toBeGreaterThanOrEqual(3);
    expect(contagem.tetoNulo).toBeGreaterThanOrEqual(10);
    expect(contagem.tetoZero).toBeGreaterThanOrEqual(3);
    expect(contagem.saldoZero).toBeGreaterThanOrEqual(10);
    expect(contagem.devidoMaiorQueExtras).toBeGreaterThanOrEqual(5);
    expect(contagem.saldoPositivo).toBeGreaterThanOrEqual(5);
  });
});
