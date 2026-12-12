import { inssDe, irrfDe, TabelaInss, TabelaIrrf } from './tabelas';

// Valores do motor contra as tabelas OFICIAIS de 2026, conferidas em fonte oficial em 2026-12-07:
// - INSS/minimum/teto: Portaria Interministerial MPS/MF n° 13/2026 (DOU 12/01/2026, seção 1, p. 58).
// - IRRF progressiva: Lei n° 15.191/2025 (vigente desde 05/2025, inalterada para 2026) e deduções da
//   página "Tributação de 2026" da Receita Federal (gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026).
// - Redutor: Lei n° 15.270/2025 (art. 3º-A da Lei n° 9.250/1995), fórmula sobre o RENDIMENTO tributável.
// Os cinco golden de IRRF são os exemplos publicados pela própria RFB (página "Exemplos de aplicação
// da Lei 15.270/2025"): salário bruto, dedução legal usada e imposto final — nada aqui vem de fonte secundária.

const INSS_2026: TabelaInss = {
  de: '2026-01-01',
  ate: null,
  teto: 847_555,
  faixas: [
    { ate: 162_100, aliquotaBps: 750, deducao: 0 },
    { ate: 290_284, aliquotaBps: 900, deducao: 2_432 },
    { ate: 435_427, aliquotaBps: 1_200, deducao: 11_140 },
    { ate: 847_555, aliquotaBps: 1_400, deducao: 19_849 },
  ],
};

const IRRF_2026: TabelaIrrf = {
  de: '2026-01-01',
  ate: null,
  deducaoPorDependente: 18_959,
  descontoSimplificado: 60_720,
  redutor: {
    zeraAteRendimento: 500_000,
    limiteCredito: 31_289,
    corteRendimento: 735_000,
    constante: 97_862,
    fatorPorMilhao: 133_145,
  },
  faixas: [
    { ate: 242_880, aliquotaBps: 0, deducao: 0 },
    { ate: 282_665, aliquotaBps: 750, deducao: 18_216 },
    { ate: 375_105, aliquotaBps: 1_500, deducao: 39_416 },
    { ate: 466_468, aliquotaBps: 2_250, deducao: 67_549 },
    { ate: null, aliquotaBps: 2_750, deducao: 90_873 },
  ],
};

describe('inssDe — tabela 2026 (Portaria MPS/MF 13/2026)', () => {
  it.each([
    [0, 0],
    [162_100, 12_158], // salário mínimo: 1.621,00 × 7,5% = 121,58
    [290_284, 23_694], // borda superior da 2ª faixa (2.902,84 × 9% − 24,32)
    [300_000, 24_860], // 3ª faixa (3.000,00 × 12% − 111,40)
    [847_555, 98_809], // teto (8.475,55 × 14% − 198,49)
    [1_000_000, 98_809], // acima do teto: nunca passa da contribuição sobre o teto
  ])('base %i → INSS %i', (base, esperado) => {
    expect(inssDe(base, INSS_2026)).toBe(esperado);
  });

  it('continuidade na borda de faixa: a diferença para baixo nunca passa de 1 centavo', () => {
    // As constantes oficiais (deduções arredondadas a centavo) criam em algumas bordas um degrau
    // de 1 centavo para baixo (ex.: 162.101 paga 121,57 e 162.100 paga 121,58) — é o mesmo
    // degrau que qualquer folha brasileira reproduz com a Portaria. O que NÃO pode é salto maior.
    expect(inssDe(290_285, INSS_2026)).toBe(inssDe(290_284, INSS_2026));
    expect(inssDe(435_428, INSS_2026)).toBeGreaterThanOrEqual(
      inssDe(435_427, INSS_2026) - 1,
    );
    expect(inssDe(162_101, INSS_2026)).toBeGreaterThanOrEqual(
      inssDe(162_100, INSS_2026) - 1,
    );
  });

  it('propriedade: não-decrescente em pelo menos 1 centavo e nunca acima do INSS do teto', () => {
    const teto = inssDe(INSS_2026.teto, INSS_2026);
    let anterior = 0;
    for (let base = 0; base <= 10_000_000; base += 997) {
      const v = inssDe(base, INSS_2026);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(teto);
      expect(v).toBeGreaterThanOrEqual(anterior - 1);
      anterior = v;
    }
  });
});

describe('irrfDe — tabela 2026 + redutor da Lei 15.270/2025', () => {
  // Os cinco exemplos oficiais da RFB, na ordem da página de exemplos.
  it('exemplo 1 da RFB: bruto 3.036,00, INSS 257,73 → desconto simplificado vence, isento', () => {
    expect(
      irrfDe(
        { rendimentoTributavel: 303_600, deducoesLegais: 25_773 },
        IRRF_2026,
      ),
    ).toBe(0);
  });

  it('exemplo 2 da RFB: bruto 4.000,00, INSS 373,41 → imposto 114,76 zerado pela redução', () => {
    expect(
      irrfDe(
        { rendimentoTributavel: 400_000, deducoesLegais: 37_341 },
        IRRF_2026,
      ),
    ).toBe(0);
  });

  it('exemplo 3 da RFB: bruto 5.000,00, INSS 509,60 → imposto 312,89 zerado pela redução', () => {
    expect(
      irrfDe(
        { rendimentoTributavel: 500_000, deducoesLegais: 50_960 },
        IRRF_2026,
      ),
    ).toBe(0);
  });

  it('exemplo 4 da RFB: bruto 6.000,00, INSS 649,60 → 562,63 − redução 179,75 = 382,88', () => {
    expect(
      irrfDe(
        { rendimentoTributavel: 600_000, deducoesLegais: 64_960 },
        IRRF_2026,
      ),
    ).toBe(38_288);
  });

  it('exemplo 5 da RFB: rendimento 7.607,20 SEM redução (a fórmula usa o rendimento, não a base)', () => {
    expect(
      irrfDe(
        { rendimentoTributavel: 760_720, deducoesLegais: 60_720 },
        IRRF_2026,
      ),
    ).toBe(101_627);
  });

  it('dedução legal com dependentes vence o simplificado quando maior', () => {
    // 40.000,00 com INSS no teto (988,09) + 2 dependentes (2 × 189,59) = 1.367,27 de dedução legal.
    // Base 38.632,73 × 27,5% = 10.624,00 − 908,73 = 9.715,27 (sem redução: rendimento > 7.350).
    const deducoes = 98_809 + 2 * IRRF_2026.deducaoPorDependente;
    expect(
      irrfDe(
        { rendimentoTributavel: 4_000_000, deducoesLegais: deducoes },
        IRRF_2026,
      ),
    ).toBe(971_527);
  });

  it('faixa de redução nos bordes: 5.000,01 zera (teto 312,89); 7.350,00 e acima sem redução', () => {
    expect(
      irrfDe({ rendimentoTributavel: 500_001, deducoesLegais: 0 }, IRRF_2026),
    ).toBe(0);
    const semReducao = irrfDe(
      { rendimentoTributavel: 735_000, deducoesLegais: 0 },
      IRRF_2026,
    );
    expect(semReducao).toBe(94_554);
    expect(
      irrfDe({ rendimentoTributavel: 735_001, deducoesLegais: 0 }, IRRF_2026),
    ).toBe(semReducao);
  });

  it('redução nunca vira crédito: imposto não pode ficar negativo', () => {
    // Rendimento baixo com INSS alto: imposto 0, redução não empresta dinheiro.
    expect(
      irrfDe(
        { rendimentoTributavel: 250_000, deducoesLegais: 12_158 },
        IRRF_2026,
      ),
    ).toBe(0);
  });

  it('propriedade: não-decrescente no rendimento com dedução legal fixa (sem salto nos bordos do redutor)', () => {
    const deducoesLegais = 50_000;
    let anterior = -1;
    for (let rend = 0; rend <= 9_000_000; rend += 997) {
      const v = irrfDe(
        { rendimentoTributavel: rend, deducoesLegais },
        IRRF_2026,
      );
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeGreaterThanOrEqual(anterior);
      anterior = v;
    }
  });
});
