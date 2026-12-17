export type ChegadaInicio = {
  vinculoId: string;
  nome: string;
  iniciais: string;
  entrada: string;
  atrasado: boolean;
};

export type PedidoInicio = {
  id: string;
  vinculoId: string;
  nome: string;
  tipo: string;
  inicio: string;
  fim: string;
  dias: number;
  motivo: string | null;
};

export type PendenciaPonto = {
  vinculoId: string;
  nome: string;
  dia: string;
  descricao: string;
};

export type Lembretes = {
  atrasados: number;
  hoje: number;
  proximos7Dias: number;
};

/** Estado da competência de folha (enum do backend, mais "sem competência"). */
export type EstadoFolhaInicio =
  'ABERTA' | 'CONSOLIDADA' | 'CALCULADA' | 'FECHADA' | 'SEM_COMPETENCIA';

/** Uma empresa na seção Folha por empresa (backend: ResumoFolhaEmpresa). */
export type EmpresaFolhaInicio = {
  empresaClienteId: string;
  nome: string;
  ano: number;
  mes: number;
  estado: EstadoFolhaInicio;
  /** Data civil ISO AAAA-MM-DD (quinto dia útil). */
  prazo: string;
  atrasada: boolean;
};

export type FolhaInicio = {
  empresas: EmpresaFolhaInicio[];
  truncado: boolean;
};

/** Obrigação do mês. O backend não envia a data original quando antecipada. */
export type ObrigacaoInicio = {
  codigo: string;
  rotulo: string;
  venceEm: string;
};

/** Custo do escritório (só ADMIN com FOLHA ligada). Valores em bps (235 = 2,35%) e centavos. */
export type CustoInicio = {
  competencia: { ano: number; mes: number };
  /** Empresas da competência do custo (M em "N de M empresas"). */
  empresasNaCompetencia: number;
  /** Empresas com folha apurada (N em "N de M empresas"). */
  empresasComFolha: number;
  heCentavos: number;
  absenteismoBps: number | null;
  rotatividade12mBps: number | null;
};

/** Resposta de GET /inicio. Campos nulos: módulo desligado no escritório. */
export type Inicio = {
  data: string;
  naEmpresa: { presentes: number; total: number } | null;
  atrasos: number | null;
  ausentes: number | null;
  pedidos: number | null;
  chegadas: ChegadaInicio[];
  pedidosPendentes: PedidoInicio[];
  pendenciasPonto: PendenciaPonto[];
  lembretes: Lembretes;
  /** Opcionais no tipo: ausente é tratado como nulo (não renderiza a seção). O backend sempre envia. */
  folha?: FolhaInicio | null;
  obrigacoes?: ObrigacaoInicio[] | null;
  custo?: CustoInicio | null;
};
