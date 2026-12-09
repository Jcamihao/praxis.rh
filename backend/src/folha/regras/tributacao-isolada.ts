import { inssDe, irrfDe, type TabelasResolvidas } from './tabelas';
import { inteiroNaFaixa, paraCentavos, type Centavos } from './valores';

export type DescontosIsolados = { inss: Centavos; irrf: Centavos };
type TabelasIsoladas = Pick<TabelasResolvidas, 'inss' | 'irrf'>;

const MAXIMO_DEPENDENTES = 100;

// Tributação em base própria (13o e saldo da rescisão): INSS com teto sobre o próprio valor e
// IRRF com dependentes e redutor, sem somar com o salário do mês.
export function descontosIsolados(
  valor: Centavos,
  dependentesIrrf: number,
  tabelas: TabelasIsoladas,
): DescontosIsolados {
  if (
    !inteiroNaFaixa(valor, 0, Number.MAX_SAFE_INTEGER) ||
    !inteiroNaFaixa(dependentesIrrf, 0, MAXIMO_DEPENDENTES)
  ) {
    throw new Error('dados de tributacao invalidos');
  }
  const inss = inssDe(valor, tabelas.inss);
  const deducoesLegais = paraCentavos(
    BigInt(inss) +
      BigInt(dependentesIrrf) * BigInt(tabelas.irrf.deducaoPorDependente),
  );
  const irrf = irrfDe(
    { rendimentoTributavel: valor, deducoesLegais },
    tabelas.irrf,
  );
  return { inss, irrf };
}
