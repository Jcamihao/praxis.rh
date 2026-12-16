import type { Obrigacao, RegraObrigacao } from './obrigacoes';

export type ResultadoParse = { obrigacoes: Obrigacao[]; avisos: string[] };

const CODIGO_VALIDO = /^[A-Z][A-Z_]*$/;

// Entrada invalida ou repetida sai da lista e vira aviso (falha fechada: nunca erro 500).
export function parseObrigacoes(parametros: unknown): ResultadoParse {
  const lista = ehObjeto(parametros) ? parametros.obrigacoes : undefined;
  if (!Array.isArray(lista)) {
    return {
      obrigacoes: [],
      avisos: ['lista de obrigacoes ausente ou invalida'],
    };
  }
  const obrigacoes: Obrigacao[] = [];
  const avisos: string[] = [];
  const codigos = new Set<string>();
  for (const item of lista) {
    const obrigacao = obrigacaoValida(item);
    if (!obrigacao) {
      avisos.push('entrada invalida (codigo ou regra)');
    } else if (codigos.has(obrigacao.codigo)) {
      avisos.push(`codigo repetido: ${obrigacao.codigo}`);
    } else {
      codigos.add(obrigacao.codigo);
      obrigacoes.push(obrigacao);
    }
  }
  return { obrigacoes, avisos };
}

function obrigacaoValida(item: unknown): Obrigacao | null {
  if (!ehObjeto(item)) return null;
  const { codigo, rotulo } = item;
  const regra = regraValida(item.regra);
  if (
    typeof codigo !== 'string' ||
    !CODIGO_VALIDO.test(codigo) ||
    typeof rotulo !== 'string' ||
    !regra
  ) {
    return null;
  }
  return { codigo, rotulo, regra };
}

function regraValida(regra: unknown): RegraObrigacao | null {
  if (!ehObjeto(regra)) return null;
  if (regra.tipo === 'DIA_DO_MES_SEGUINTE' && inteiroEntre(regra.dia, 1, 28)) {
    return { tipo: regra.tipo, dia: regra.dia };
  }
  if (regra.tipo === 'DIAS_ANTES_DO_GOZO' && inteiroEntre(regra.dias, 0, 365)) {
    return { tipo: regra.tipo, dias: regra.dias };
  }
  return null;
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function inteiroEntre(
  valor: unknown,
  minimo: number,
  maximo: number,
): valor is number {
  return (
    typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor >= minimo &&
    valor <= maximo
  );
}
