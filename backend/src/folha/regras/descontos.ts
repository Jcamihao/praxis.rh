import { inteiroNaFaixa, type Centavos } from './valores';
import type { CodigoVerba, VerbaCalculada } from './verbas';

export const TIPOS_DESCONTO = ['UNIFORME', 'PLANO_SAUDE', 'OUTROS'] as const;
export type TipoDesconto = (typeof TIPOS_DESCONTO)[number];

const CODIGO_DO_TIPO: Record<TipoDesconto, CodigoVerba> = {
  UNIFORME: 'DESCONTO_UNIFORME',
  PLANO_SAUDE: 'DESCONTO_PLANO_SAUDE',
  OUTROS: 'DESCONTO_OUTROS',
};
const CODIGOS_DESCONTO: readonly string[] = Object.values(CODIGO_DO_TIPO);

// HIPOTESE a validar com o advogado (CLT art. 462): teto dos descontos APROVADOS sobre o bruto
// da competencia, em bps (3000 = 30%). Nao e regra fechada. O que passa do teto nao e aplicado
// e sai como aviso no calculo.
// Bruto do teto = proventos da linha SEM salario-familia (beneficio previdenciario, nao salario:
// incluir inflaria o teto). Alem do teto, o desconto nunca passa do liquido que sobra antes dele:
// o desconto sozinho nunca deixa o liquido negativo.
export const LIMITE_DESCONTOS_BPS = 3000;
export const AVISO_LIMITE_DESCONTOS =
  'descontos acima do limite do bruto: excedente nao aplicado';

const VALOR_MAXIMO = 2_147_483_647;
const CODIGO_FORA_DO_BRUTO = 'SALARIO_FAMILIA';

export type DescontoAprovado = { tipo: TipoDesconto; valor: Centavos };
export type ResultadoDescontos = { verbas: VerbaCalculada[]; avisos: string[] };
type VerbaGravada = { codigo: string; evento: string; valor: number };

export function isTipoDesconto(valor: string): valor is TipoDesconto {
  return (TIPOS_DESCONTO as readonly string[]).includes(valor);
}

export function descricaoValida(
  tipo: TipoDesconto,
  descricao: string | undefined,
): boolean {
  if (tipo !== 'OUTROS') return true;
  return (descricao ?? '').trim().length > 0;
}

// Data civil AAAA-MM-DD, existente no calendario e nao posterior a "hoje" (AAAA-MM-DD).
export function autorizacaoValida(
  autorizacaoEm: string,
  hoje: string,
): boolean {
  const data = new Date(`${autorizacaoEm}T00:00:00Z`);
  if (Number.isNaN(data.getTime())) return false;
  if (data.toISOString().slice(0, 10) !== autorizacaoEm) return false;
  return autorizacaoEm <= hoje;
}

export function limiteDeDescontos(bruto: Centavos): Centavos {
  return Number((BigInt(bruto) * BigInt(LIMITE_DESCONTOS_BPS)) / 10_000n);
}

function somaDoTipo(
  aprovados: readonly DescontoAprovado[],
  tipo: TipoDesconto,
): number {
  return aprovados
    .filter((desconto) => desconto.tipo === tipo)
    .reduce((total, { valor }) => {
      if (!inteiroNaFaixa(valor, 1, VALOR_MAXIMO)) {
        throw new Error('desconto invalido');
      }
      return total + valor;
    }, 0);
}

// Aplica os aprovados na ordem fixa (UNIFORME, PLANO_SAUDE, OUTROS) ate o teto do bruto.
// O que nao cabe no teto nao entra no liquido e gera aviso. Nunca corta sem avisar.
export function descontosDaLinha(
  bruto: Centavos,
  aprovados: readonly DescontoAprovado[],
  liquidoAntes: Centavos = bruto,
): ResultadoDescontos {
  if (!inteiroNaFaixa(bruto, 0, Number.MAX_SAFE_INTEGER)) {
    throw new Error('bruto invalido para descontos');
  }
  let restante = Math.min(limiteDeDescontos(bruto), Math.max(0, liquidoAntes));
  let excedente = 0;
  const verbas: VerbaCalculada[] = [];
  for (const tipo of TIPOS_DESCONTO) {
    const pedido = somaDoTipo(aprovados, tipo);
    const aplicado = Math.min(pedido, restante);
    restante -= aplicado;
    excedente += pedido - aplicado;
    if (aplicado > 0) {
      verbas.push({
        codigo: CODIGO_DO_TIPO[tipo],
        evento: 'DEDUCAO',
        valor: aplicado,
      });
    }
  }
  return { verbas, avisos: excedente > 0 ? [AVISO_LIMITE_DESCONTOS] : [] };
}

function somaDoEvento(
  verbas: readonly VerbaGravada[],
  evento: string,
  ignorados: readonly string[] = [],
): number {
  return verbas
    .filter(
      (verba) => verba.evento === evento && !ignorados.includes(verba.codigo),
    )
    .reduce((total, verba) => total + verba.valor, 0);
}

// Descontos da linha a partir das verbas dela (os descontos ja gravadas nelas sao ignorados).
// Mesma conta no calculo e na conferencia do fechamento.
export function descontosDasVerbas(
  verbas: readonly VerbaGravada[],
  aprovados: readonly DescontoAprovado[],
): ResultadoDescontos {
  const base = verbas.filter(
    (verba) => !CODIGOS_DESCONTO.includes(verba.codigo),
  );
  const bruto = somaDoEvento(base, 'PROVENTO', [CODIGO_FORA_DO_BRUTO]);
  const liquidoAntes =
    somaDoEvento(base, 'PROVENTO') - somaDoEvento(base, 'DEDUCAO');
  return descontosDaLinha(bruto, aprovados, liquidoAntes);
}

// Confere o que a linha gravada tem com o que os aprovados dariam hoje (usado no fechamento).
export function descontosConferem(
  verbas: readonly VerbaGravada[],
  aprovados: readonly DescontoAprovado[],
): boolean {
  const gravados = verbas
    .filter(
      (verba) =>
        verba.evento === 'DEDUCAO' && CODIGOS_DESCONTO.includes(verba.codigo),
    )
    .map((verba) => `${verba.codigo}:${verba.valor}`)
    .sort();
  const esperados = descontosDasVerbas(verbas, aprovados)
    .verbas.map((verba) => `${verba.codigo}:${verba.valor}`)
    .sort();
  return gravados.join('|') === esperados.join('|');
}
