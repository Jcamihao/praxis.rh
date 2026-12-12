// Resolutores fiscais puros: o motor recebe a tabela JÁ RESOLVIDA pela competência e nunca
// consulta banco (design seção 7). Estrutura aberta o bastante para 2026 e para o que vem:
// faixas progressivas por "até", deduções e o redutor parametrizado da Lei 15.270/2025.
import { arredondarFracao, type Centavos } from './valores';

export type Faixa = {
  // Borda superior da faixa em centavos; null = sem teto (a última faixa da progressiva).
  ate: Centavos | null;
  aliquotaBps: number;
  deducao: Centavos;
};

export type TabelaInss = {
  de: string; // 'AAAA-MM-DD'
  ate: string | null;
  teto: Centavos;
  faixas: Faixa[]; // ordenadas por `ate` crescente
};

export type RedutorIrrf = {
  // Rendimentos até aqui têm redução do imposto de até `limiteCredito`, zerando-o (art. 3º-A,
  // 1ª faixa da Lei 9.250/1995 incluído pela Lei 15.270/2025).
  zeraAteRendimento: Centavos;
  limiteCredito: Centavos;
  // Entre `zeraAteRendimento` e `corteRendimento`: redução = constante − rendimento × fator,
  // decrescente até zero. Acima de `corteRendimento`, nenhuma redução. A base de conta da
  // redução é o RENDIMENTO tributável, não a base de cálculo (página de exemplos da RFB).
  corteRendimento: Centavos;
  constante: Centavos;
  fatorPorMilhao: number; // 0,133145 = 133.145/milhão
};

export type TabelaIrrf = {
  de: string;
  ate: string | null;
  faixas: Faixa[]; // ordenadas por `ate` crescente, última com ate null
  deducaoPorDependente: Centavos;
  descontoSimplificado: Centavos; // 25% do topo da 1ª faixa (R$ 607,20 em 2026)
  redutor: RedutorIrrf | null;
};

export type TabelasResolvidas = {
  inss: TabelaInss;
  irrf: TabelaIrrf;
  salarioMinimo: Centavos;
  salarioFamilia: { teto: Centavos; valor: Centavos };
};

export type EntradaIrrf = {
  rendimentoTributavel: Centavos; // bruto tributável do mês (o que o redutor usa)
  deducoesLegais: Centavos; // INSS + dependentes + pensão + ... (a fonte pagadora compara com o simplificado)
};

function impostoPelaProgressiva(base: Centavos, faixas: Faixa[]): Centavos {
  if (base <= 0) return 0;
  for (const faixa of faixas) {
    if (faixa.ate === null || base <= faixa.ate) {
      const numerador =
        BigInt(base) * BigInt(faixa.aliquotaBps) -
        BigInt(faixa.deducao) * 10_000n;
      return numerador > 0n ? arredondarFracao(numerador, 10_000n) : 0;
    }
  }
  throw new Error('tabela sem faixa para a base');
}

export function inssDe(base: Centavos, tabela: TabelaInss): Centavos {
  if (base <= 0) return 0;
  return impostoPelaProgressiva(Math.min(base, tabela.teto), tabela.faixas);
}

export function irrfDe(entrada: EntradaIrrf, tabela: TabelaIrrf): Centavos {
  // Fonte pagadora usa a dedução mais vantajosa: legal (INSS+dependentes+pensão) ou simplificada.
  const desconto = Math.max(
    entrada.deducoesLegais,
    tabela.descontoSimplificado,
  );
  const base = Math.max(0, entrada.rendimentoTributavel - desconto);
  const imposto = impostoPelaProgressiva(base, tabela.faixas);
  if (!tabela.redutor) return imposto;

  const r = tabela.redutor;
  const rendimento = entrada.rendimentoTributavel;
  let reducao = 0;
  if (rendimento <= r.zeraAteRendimento) {
    reducao = Math.min(imposto, r.limiteCredito);
  } else if (rendimento <= r.corteRendimento) {
    const numerador =
      BigInt(r.constante) * 1_000_000n -
      BigInt(rendimento) * BigInt(r.fatorPorMilhao);
    if (numerador > 0n) {
      reducao = Math.min(imposto, arredondarFracao(numerador, 1_000_000n));
    }
  }
  return Math.max(0, imposto - reducao);
}

// Salário-família: cota por dependente quando a remuneração do mês não passa do teto
// (Portaria MPS/MF 13/2026: R$ 67,54 até R$ 1.980,38 em 2026).
export function salarioFamiliaDe(
  remuneracao: Centavos,
  dependentesElegiveis: number,
  tabela: TabelasResolvidas['salarioFamilia'],
): Centavos {
  if (remuneracao > tabela.teto || dependentesElegiveis <= 0) return 0;
  return arredondarFracao(
    BigInt(tabela.valor) * BigInt(dependentesElegiveis),
    1n,
  );
}
