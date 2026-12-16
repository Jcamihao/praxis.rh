import { numeroDoDia } from '../../comum/datas';

export type Competencia = { ano: number; mes: number };
export type PeriodoCompetencia = { de: string; ate: string };
export type IntervaloDeAusencia = { inicio: string; fim: string };
// Categoria de pagamento: a especie clinica nunca entra no snapshot (LGPD).
export const CATEGORIAS_PAGAMENTO = [
  'EMPRESA_15_DIAS',
  'INSS',
  'MATERNIDADE_EMPRESA',
  'SEM_REMUNERACAO',
] as const;
export type CategoriaPagamento = (typeof CATEGORIAS_PAGAMENTO)[number];
export type AfastamentoSnapshot = {
  categoria: CategoriaPagamento;
  inicio: string;
  fim: string | null;
};

export type SnapshotConsolidado = {
  vinculoId: string;
  horasTrabalhadasMinutos: number;
  minutosHe50: number;
  minutosHe100: number;
  minutosHeAcimaDoTeto: number;
  horasCompensadasMinutos: number;
  horasExcedentesMinutos: number;
  ajustesTardios: number;
  minutosNoturnos: number;
  faltasInjustificadas: number;
  faltasComAtestado: number;
  faltasDescartadas: number;
  atrasosMinutos: number;
  bancoHorasMinutos: number;
  diasRepousoMes: number;
  diasUteisMes: number;
  diasUteisTrabalhados: number;
  ferias: {
    abonoDias: number;
    ausenciasPeriodoAquisitivo: number;
    periodos: IntervaloDeAusencia[];
  } | null;
  afastamentos: AfastamentoSnapshot[];
  // Dias civis com hora extra. Campo aditivo: snapshot antigo sem ele vale []. Informativo:
  // pode divergir de minutosHe50/minutosHe100 quando o convenio reclassifica os minutos
  // (classificarHorasComConvencao, em calculo.service.ts).
  diasComHe: string[];
};

const DIAS_COM_HE_MAX = 31;
const CAMPO_ADITIVO = 'diasComHe';
const CAMPOS_PENDENTES = ['ferias', 'afastamentos'] as const;
export type CampoPendente = (typeof CAMPOS_PENDENTES)[number];
export type SnapshotConsolidacao = Omit<SnapshotConsolidado, CampoPendente> &
  Partial<Pick<SnapshotConsolidado, CampoPendente>> & {
    pendencias: CampoPendente[];
  };

export type PatchConsolidacao = Partial<Omit<SnapshotConsolidado, 'vinculoId'>>;

const MINUTOS_POR_DIA = 24 * 60;
// Calculado pela consolidacao: nao e editavel (o snapshot nao guarda o teto, so o excedente).
const CAMPO_TETO_HE = 'minutosHeAcimaDoTeto';
// Destino das HE (banco, a pagar, excedente): calculados pela consolidacao, nao editaveis.
// horasExcedentesMinutos == minutosHeAcimaDoTeto sem banco; com banco, desconta a compensacao.
const CAMPOS_MINUTOS_CALCULADOS = [
  CAMPO_TETO_HE,
  'horasCompensadasMinutos',
  'horasExcedentesMinutos',
] as const;
// Contagem calculada pela consolidacao (ajustes tardios): nao editavel, ausente conta como zero.
const CAMPOS_CALCULADOS_COM_PADRAO = [
  ...CAMPOS_MINUTOS_CALCULADOS,
  'ajustesTardios',
] as const;
const LIMITE_CONTAGEM = 2147483647;
const CAMPOS_MINUTOS = [
  'horasTrabalhadasMinutos',
  'minutosHe50',
  'minutosHe100',
  'minutosNoturnos',
  'atrasosMinutos',
] as const;
const CAMPOS_DIAS = [
  'faltasInjustificadas',
  'faltasComAtestado',
  'faltasDescartadas',
  'diasRepousoMes',
  'diasUteisMes',
  'diasUteisTrabalhados',
] as const;
const CAMPOS_EDITAVEIS = new Set<string>([
  ...CAMPOS_MINUTOS,
  ...CAMPOS_DIAS,
  'bancoHorasMinutos',
  'ferias',
  'afastamentos',
]);

export function snapshotZerado(vinculoId: string): SnapshotConsolidacao {
  return {
    vinculoId,
    horasTrabalhadasMinutos: 0,
    minutosHe50: 0,
    minutosHe100: 0,
    minutosHeAcimaDoTeto: 0,
    horasCompensadasMinutos: 0,
    horasExcedentesMinutos: 0,
    ajustesTardios: 0,
    minutosNoturnos: 0,
    faltasInjustificadas: 0,
    faltasComAtestado: 0,
    faltasDescartadas: 0,
    atrasosMinutos: 0,
    bancoHorasMinutos: 0,
    diasRepousoMes: 0,
    diasUteisMes: 0,
    diasUteisTrabalhados: 0,
    ferias: null,
    afastamentos: [],
    diasComHe: [],
    pendencias: [],
  };
}

const objeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);
const inteiro = (valor: unknown, min: number, max: number): valor is number =>
  typeof valor === 'number' &&
  Number.isInteger(valor) &&
  valor >= min &&
  valor <= max;

export function diaCivilValido(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }
  const data = new Date(`${valor}T00:00:00Z`);
  return (
    Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor
  );
}

export function registrarPendencias(
  dados: SnapshotConsolidacao,
  pendencias: CampoPendente[],
): SnapshotConsolidacao {
  const snapshot = { ...dados, pendencias };
  for (const campo of pendencias) delete snapshot[campo];
  return snapshot;
}

function intervaloNoPeriodo(
  valor: unknown,
  periodo: PeriodoCompetencia,
): valor is IntervaloDeAusencia {
  return (
    objeto(valor) &&
    Object.keys(valor).length === 2 &&
    diaCivilValido(valor.inicio) &&
    valor.inicio <= periodo.ate &&
    diaCivilValido(valor.fim) &&
    valor.fim >= valor.inicio &&
    valor.fim >= periodo.de
  );
}

function feriasValidas(valor: unknown, periodo: PeriodoCompetencia): boolean {
  return (
    valor === null ||
    (objeto(valor) &&
      Object.keys(valor).length === 3 &&
      inteiro(valor.abonoDias, 0, 10) &&
      inteiro(valor.ausenciasPeriodoAquisitivo, 0, 366) &&
      Array.isArray(valor.periodos) &&
      valor.periodos.length > 0 &&
      valor.periodos.length <= 31 &&
      valor.periodos.every((p) => intervaloNoPeriodo(p, periodo)))
  );
}

function diasComHeValidos(
  valor: unknown,
  periodo: PeriodoCompetencia,
): boolean {
  return (
    Array.isArray(valor) &&
    valor.length <= DIAS_COM_HE_MAX &&
    valor.every(
      (dia, indice) =>
        diaCivilValido(dia) &&
        dia >= periodo.de &&
        dia <= periodo.ate &&
        (indice === 0 || valor[indice - 1] < dia),
    )
  );
}

function afastamentoValido(
  valor: unknown,
  periodo: PeriodoCompetencia,
): boolean {
  return (
    objeto(valor) &&
    Object.keys(valor).length === 3 &&
    CATEGORIAS_PAGAMENTO.includes(valor.categoria as CategoriaPagamento) &&
    diaCivilValido(valor.inicio) &&
    valor.inicio <= periodo.ate &&
    (valor.fim === null ||
      (diaCivilValido(valor.fim) &&
        valor.fim >= valor.inicio &&
        valor.fim >= periodo.de))
  );
}

// Snapshot gravado antes de um campo calculado nao o tem: ausente conta como zero.
function comCamposCalculadosPadrao(
  dados: Record<string, unknown>,
): Record<string, unknown> {
  const completo = { ...dados };
  for (const campo of CAMPOS_CALCULADOS_COM_PADRAO) {
    if (!Object.hasOwn(completo, campo)) completo[campo] = 0;
  }
  return completo;
}

export function snapshotValido(
  dados: unknown,
  vinculoId: string,
  periodo: PeriodoCompetencia,
): dados is SnapshotConsolidacao {
  return (
    objeto(dados) &&
    snapshotCompletoValido(comCamposCalculadosPadrao(dados), vinculoId, periodo)
  );
}

function snapshotCompletoValido(
  dados: Record<string, unknown>,
  vinculoId: string,
  periodo: PeriodoCompetencia,
): boolean {
  if (dados.vinculoId !== vinculoId || !Array.isArray(dados.pendencias)) {
    return false;
  }
  const pendencias = new Set<unknown>(dados.pendencias);
  if (
    pendencias.size !== dados.pendencias.length ||
    [...pendencias].some(
      (campo) => !CAMPOS_PENDENTES.includes(campo as CampoPendente),
    ) ||
    // vinculoId, pendencias e os campos calculados (fora de CAMPOS_EDITAVEIS); o campo aditivo
    // (diasComHe) nao entra na conta.
    Object.keys(dados).filter((chave) => chave !== CAMPO_ADITIVO).length !==
      CAMPOS_EDITAVEIS.size +
        CAMPOS_CALCULADOS_COM_PADRAO.length +
        2 -
        pendencias.size ||
    [...pendencias].some((campo) => Object.hasOwn(dados, campo as string))
  ) {
    return false;
  }
  const diasNoMes = numeroDoDia(periodo.ate) - numeroDoDia(periodo.de) + 1;
  const minutosNoMes = diasNoMes * MINUTOS_POR_DIA;
  return (
    [...CAMPOS_MINUTOS, ...CAMPOS_MINUTOS_CALCULADOS].every((campo) =>
      inteiro(dados[campo], 0, minutosNoMes),
    ) &&
    inteiro(dados.ajustesTardios, 0, LIMITE_CONTAGEM) &&
    CAMPOS_DIAS.every((campo) => inteiro(dados[campo], 0, diasNoMes)) &&
    inteiro(dados.bancoHorasMinutos, -2147483648, 2147483647) &&
    (dados.horasCompensadasMinutos as number) +
      (dados.horasExcedentesMinutos as number) <=
      (dados.minutosHe50 as number) + (dados.minutosHe100 as number) &&
    (pendencias.has('ferias') || feriasValidas(dados.ferias, periodo)) &&
    (pendencias.has('afastamentos') ||
      (Array.isArray(dados.afastamentos) &&
        dados.afastamentos.length <= diasNoMes &&
        dados.afastamentos.every((valor) =>
          afastamentoValido(valor, periodo),
        ))) &&
    (!Object.hasOwn(dados, CAMPO_ADITIVO) ||
      diasComHeValidos(dados.diasComHe, periodo))
  );
}

export function snapshotPronto(
  dados: SnapshotConsolidacao,
): dados is SnapshotConsolidado & { pendencias: [] } {
  return dados.pendencias.length === 0;
}

export function aplicarCorrecao(
  atual: SnapshotConsolidacao,
  patch: PatchConsolidacao,
  periodo: PeriodoCompetencia,
): SnapshotConsolidacao | null {
  const camposAlterados = Object.entries(patch).filter(
    ([, valor]) => valor !== undefined,
  );
  if (
    !camposAlterados.length ||
    camposAlterados.some(([campo]) => !CAMPOS_EDITAVEIS.has(campo))
  ) {
    return null;
  }
  const corrigido = {
    ...atual,
    ...Object.fromEntries(camposAlterados),
    pendencias: atual.pendencias.filter(
      (campo) => !Object.hasOwn(patch, campo) || patch[campo] === undefined,
    ),
  };
  return snapshotValido(corrigido, atual.vinculoId, periodo) ? corrigido : null;
}
