import { numeroDoDia } from '../../comum/datas';

export type Competencia = { ano: number; mes: number };
export type PeriodoCompetencia = { de: string; ate: string };

export type SnapshotConsolidado = {
  vinculoId: string;
  horasTrabalhadasMinutos: number;
  minutosHe50: number;
  minutosHe100: number;
  minutosNoturnos: number;
  faltasInjustificadas: number;
  faltasComAtestado: number;
  atrasosMinutos: number;
  bancoHorasMinutos: number;
  dsrMinutos: number;
  diasUteisMes: number;
  diasUteisTrabalhados: number;
  ferias: {
    diasNoMes: number;
    abonoDeferido: boolean;
    ausenciasPeriodoAquisitivo: number;
  } | null;
  afastamentos: { especie: string; inicio: string; fim: string | null }[];
};

const CAMPOS_PENDENTES = ['dsrMinutos', 'ferias', 'afastamentos'] as const;
export type CampoPendente = (typeof CAMPOS_PENDENTES)[number];
export type SnapshotConsolidacao = Omit<SnapshotConsolidado, CampoPendente> &
  Partial<Pick<SnapshotConsolidado, CampoPendente>> & {
    pendencias: CampoPendente[];
  };

export type PatchConsolidacao = Partial<Omit<SnapshotConsolidado, 'vinculoId'>>;

const MINUTOS_POR_DIA = 24 * 60;
const CAMPOS_MINUTOS = [
  'horasTrabalhadasMinutos',
  'minutosHe50',
  'minutosHe100',
  'minutosNoturnos',
  'atrasosMinutos',
  'dsrMinutos',
] as const;
const CAMPOS_DIAS = [
  'faltasInjustificadas',
  'faltasComAtestado',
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
    minutosNoturnos: 0,
    faltasInjustificadas: 0,
    faltasComAtestado: 0,
    atrasosMinutos: 0,
    bancoHorasMinutos: 0,
    dsrMinutos: 0,
    diasUteisMes: 0,
    diasUteisTrabalhados: 0,
    ferias: null,
    afastamentos: [],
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

function feriasValidas(valor: unknown, diasNoMes: number): boolean {
  return (
    valor === null ||
    (objeto(valor) &&
      Object.keys(valor).length === 3 &&
      inteiro(valor.diasNoMes, 1, diasNoMes) &&
      typeof valor.abonoDeferido === 'boolean' &&
      inteiro(valor.ausenciasPeriodoAquisitivo, 0, 366))
  );
}

function afastamentoValido(
  valor: unknown,
  periodo: PeriodoCompetencia,
): boolean {
  return (
    objeto(valor) &&
    Object.keys(valor).length === 3 &&
    typeof valor.especie === 'string' &&
    /^[A-Z][A-Z0-9_]{0,59}$/.test(valor.especie) &&
    diaCivilValido(valor.inicio) &&
    valor.inicio <= periodo.ate &&
    (valor.fim === null ||
      (diaCivilValido(valor.fim) &&
        valor.fim >= valor.inicio &&
        valor.fim >= periodo.de))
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

export function snapshotValido(
  dados: unknown,
  vinculoId: string,
  periodo: PeriodoCompetencia,
): dados is SnapshotConsolidacao {
  if (
    !objeto(dados) ||
    dados.vinculoId !== vinculoId ||
    !Array.isArray(dados.pendencias)
  ) {
    return false;
  }
  const pendencias = new Set<unknown>(dados.pendencias);
  if (
    pendencias.size !== dados.pendencias.length ||
    [...pendencias].some(
      (campo) => !CAMPOS_PENDENTES.includes(campo as CampoPendente),
    ) ||
    Object.keys(dados).length !== CAMPOS_EDITAVEIS.size + 2 - pendencias.size ||
    [...pendencias].some((campo) => Object.hasOwn(dados, campo as string))
  ) {
    return false;
  }
  const diasNoMes = numeroDoDia(periodo.ate) - numeroDoDia(periodo.de) + 1;
  const minutosNoMes = diasNoMes * MINUTOS_POR_DIA;
  return (
    CAMPOS_MINUTOS.every(
      (campo) =>
        pendencias.has(campo) || inteiro(dados[campo], 0, minutosNoMes),
    ) &&
    CAMPOS_DIAS.every((campo) => inteiro(dados[campo], 0, diasNoMes)) &&
    inteiro(dados.bancoHorasMinutos, -2147483648, 2147483647) &&
    (pendencias.has('ferias') || feriasValidas(dados.ferias, diasNoMes)) &&
    (pendencias.has('afastamentos') ||
      (Array.isArray(dados.afastamentos) &&
        dados.afastamentos.length <= diasNoMes &&
        dados.afastamentos.every((valor) => afastamentoValido(valor, periodo))))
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
