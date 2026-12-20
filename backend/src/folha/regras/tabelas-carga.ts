import { numeroDoDia } from '../../comum/datas';

export const TIPOS_EXIGIDOS_PELA_FOLHA = [
  'INSS',
  'IRRF_MENSAL',
  'MINIMO',
  'SALARIO_FAMILIA',
] as const;
export type TipoTabela = (typeof TIPOS_EXIGIDOS_PELA_FOLHA)[number];

// Tabelas progressivas usam faixas com teto na anterior e sem teto na ultima.
const PROGRESSIVOS: readonly string[] = ['INSS', 'IRRF_MENSAL'];
const PARAMETROS_OBRIGATORIOS: Record<TipoTabela, readonly string[]> = {
  INSS: ['teto'],
  IRRF_MENSAL: ['deducaoPorDependente', 'descontoSimplificado'],
  MINIMO: ['valor'],
  SALARIO_FAMILIA: ['teto', 'valor'],
};
const CAMPOS_REDUTOR = [
  'zeraAteRendimento',
  'limiteCredito',
  'corteRendimento',
  'constante',
  'fatorPorMilhao',
] as const;
const ALIQUOTA_MAXIMA_BPS = 10_000;

// Mensagens sem valor digitado: nunca ecoam o conteudo do arquivo.
export class ErroCargaTabela extends Error {}

export type FaixaCarga = {
  ordem: number;
  ateCentavos: number | null;
  aliquotaBps: number;
  deducaoCentavos: number;
};

export type TabelaCarga = {
  tipo: TipoTabela;
  de: string;
  ate: string | null;
  parametros: Record<string, unknown>;
  faixas: FaixaCarga[];
  fonte: string;
};

// Forma comum de uma linha de TabelaLegal (carga nova ou ja gravada). `parametros` leva a `fonte`.
export type RegistroTabela = {
  id: string;
  tipo: string;
  de: string;
  ate: string | null;
  parametros: Record<string, unknown>;
  faixas: FaixaCarga[];
};

export type DecisaoCarga = 'GRAVAR' | 'JA_CARREGADA';

export function validarTabelaCarga(entrada: unknown): TabelaCarga {
  const obj = objetoSimples(entrada, 'o arquivo deve conter um objeto JSON');
  const tipo = tipoConhecido(obj.tipo);
  const de = dataCivil(obj.de, 'de');
  const ate = obj.ate === null ? null : dataCivil(obj.ate, 'ate');
  if (ate !== null && numeroDoDia(ate) < numeroDoDia(de)) {
    throw new ErroCargaTabela('ate nao pode ser anterior a de');
  }
  return {
    tipo,
    de,
    ate,
    parametros: parametrosDo(tipo, obj.parametros),
    faixas: faixasDo(tipo, obj.faixas),
    fonte: textoNaoVazio(obj.fonte, 'fonte'),
  };
}

export function paraRegistro(tabela: TabelaCarga): RegistroTabela {
  return {
    id: `tabelalegal-${tabela.tipo.toLowerCase()}-${tabela.de}`,
    tipo: tabela.tipo,
    de: tabela.de,
    ate: tabela.ate,
    parametros: { ...tabela.parametros, fonte: tabela.fonte },
    faixas: tabela.faixas,
  };
}

// Decide sem gravar: JA_CARREGADA se a mesma tabela ja esta; erro se conflita com a vigencia de outra.
export function planejarCarga(
  novo: RegistroTabela,
  existentes: RegistroTabela[],
): DecisaoCarga {
  const mesmoTipo = existentes.filter((e) => e.tipo === novo.tipo);
  const mesmoInicio = mesmoTipo.find((e) => e.de === novo.de);
  if (mesmoInicio) {
    if (assinatura(mesmoInicio) === assinatura(novo)) return 'JA_CARREGADA';
    throw new ErroCargaTabela(
      'ja existe tabela deste tipo com a mesma data de inicio e conteudo diferente: nada foi gravado',
    );
  }
  for (const existente of mesmoTipo) {
    if (existente.ate === null && sobrepoe(novo, existente)) {
      throw new ErroCargaTabela(
        'ja existe tabela deste tipo com vigencia aberta: feche a antiga por migration do dono antes de carregar a nova',
      );
    }
    if (sobrepoe(novo, existente)) {
      throw new ErroCargaTabela(
        'vigencia sobreposta a tabela ja carregada deste tipo: nada foi gravado',
      );
    }
  }
  return 'GRAVAR';
}

export const ehTipoExigido = (valor: string): valor is TipoTabela =>
  (TIPOS_EXIGIDOS_PELA_FOLHA as readonly string[]).includes(valor);

function sobrepoe(a: RegistroTabela, b: RegistroTabela): boolean {
  return numeroDoDia(a.de) <= fimEmDias(b) && numeroDoDia(b.de) <= fimEmDias(a);
}

function fimEmDias(r: RegistroTabela): number {
  return r.ate === null ? Infinity : numeroDoDia(r.ate);
}

// Compara o conteudo que a tabela grava, independente da ordem das chaves que o jsonb devolve.
function assinatura(r: RegistroTabela): string {
  return canonico({
    ate: r.ate,
    parametros: r.parametros,
    faixas: [...r.faixas]
      .sort((a, b) => a.ordem - b.ordem)
      .map((f) => ({
        ordem: f.ordem,
        ateCentavos: f.ateCentavos,
        aliquotaBps: f.aliquotaBps,
        deducaoCentavos: f.deducaoCentavos,
      })),
  });
}

function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const obj = valor as Record<string, unknown>;
    const pares = Object.keys(obj)
      .sort()
      .map((chave) => `${JSON.stringify(chave)}:${canonico(obj[chave])}`);
    return `{${pares.join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

function objetoSimples(
  valor: unknown,
  mensagem: string,
): Record<string, unknown> {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new ErroCargaTabela(mensagem);
  }
  return valor as Record<string, unknown>;
}

function tipoConhecido(valor: unknown): TipoTabela {
  if (typeof valor === 'string' && ehTipoExigido(valor)) return valor;
  throw new ErroCargaTabela(
    'tipo desconhecido: use INSS, IRRF_MENSAL, MINIMO ou SALARIO_FAMILIA',
  );
}

function dataCivil(valor: unknown, campo: string): string {
  const mensagem = `${campo} precisa ser data AAAA-MM-DD valida`;
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new ErroCargaTabela(mensagem);
  }
  const [ano, mes, dia] = valor.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.toISOString().slice(0, 10) !== valor) {
    throw new ErroCargaTabela(mensagem);
  }
  return valor;
}

function inteiroNaoNegativo(valor: unknown, campo: string): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < 0) {
    throw new ErroCargaTabela(`${campo} precisa ser inteiro nao negativo`);
  }
  return valor;
}

function textoNaoVazio(valor: unknown, campo: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw new ErroCargaTabela(`${campo} obrigatorio (ex.: numero da portaria)`);
  }
  return valor;
}

function parametrosDo(
  tipo: TipoTabela,
  valor: unknown,
): Record<string, unknown> {
  const obj = objetoSimples(valor, 'parametros deve ser objeto');
  for (const campo of PARAMETROS_OBRIGATORIOS[tipo]) {
    inteiroNaoNegativo(obj[campo], `parametros.${campo}`);
  }
  if (
    tipo === 'IRRF_MENSAL' &&
    obj.redutor !== undefined &&
    obj.redutor !== null
  ) {
    const redutor = objetoSimples(
      obj.redutor,
      'parametros.redutor deve ser objeto',
    );
    for (const campo of CAMPOS_REDUTOR) {
      inteiroNaoNegativo(redutor[campo], `parametros.redutor.${campo}`);
    }
  }
  return { ...obj };
}

function faixasDo(tipo: TipoTabela, valor: unknown): FaixaCarga[] {
  if (!Array.isArray(valor)) throw new ErroCargaTabela('faixas deve ser lista');
  const progressiva = PROGRESSIVOS.includes(tipo);
  if (!progressiva) {
    if (valor.length > 0) {
      throw new ErroCargaTabela('este tipo nao usa faixas: faixas deve ser []');
    }
    return [];
  }
  if (valor.length === 0)
    throw new ErroCargaTabela('tabela progressiva sem faixas');
  const faixas = valor.map((item, indice) => faixaDo(item, indice));
  faixas.forEach((faixa, indice) => {
    const ultima = indice === faixas.length - 1;
    if (ultima && faixa.ateCentavos !== null) {
      throw new ErroCargaTabela(
        'a ultima faixa da progressiva precisa ser sem teto (ateCentavos null)',
      );
    }
    if (!ultima && faixa.ateCentavos === null) {
      throw new ErroCargaTabela('so a ultima faixa pode ser sem teto');
    }
    const anterior = faixas[indice - 1];
    if (
      anterior &&
      faixa.ateCentavos !== null &&
      anterior.ateCentavos !== null &&
      faixa.ateCentavos <= anterior.ateCentavos
    ) {
      throw new ErroCargaTabela('faixas com teto fora de ordem crescente');
    }
  });
  return faixas;
}

function faixaDo(item: unknown, indice: number): FaixaCarga {
  const obj = objetoSimples(item, 'cada faixa deve ser objeto');
  if (obj.ordem !== indice + 1) {
    throw new ErroCargaTabela('faixas com ordem nao consecutiva a partir de 1');
  }
  const aliquotaBps = inteiroNaoNegativo(obj.aliquotaBps, 'faixa.aliquotaBps');
  if (aliquotaBps > ALIQUOTA_MAXIMA_BPS) {
    throw new ErroCargaTabela('faixa.aliquotaBps acima de 10000');
  }
  return {
    ordem: indice + 1,
    ateCentavos:
      obj.ateCentavos === null
        ? null
        : inteiroNaoNegativo(obj.ateCentavos, 'faixa.ateCentavos'),
    aliquotaBps,
    deducaoCentavos: inteiroNaoNegativo(
      obj.deducaoCentavos,
      'faixa.deducaoCentavos',
    ),
  };
}
