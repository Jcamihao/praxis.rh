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
};
