import {
  diasCorridos,
  type OrigemAusencia,
  type SituacaoAusencia,
  type TipoAusencia,
} from './regras';

// Forma publica de uma ausencia. Sem nome de pessoa: so ids. observacao ja vem decifrada (ou null).
export type AusenciaDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  dias: number;
  situacao: SituacaoAusencia;
  origem: OrigemAusencia;
  observacao: string | null;
  abonoDias: number | null;
  especie: string | null;
  criadoEm: string;
  decididoEm: string | null;
};

// Pedido (rotas de pedidos e de decisao): alem do DTO, o motivo da recusa decifrado (ou null).
export type PedidoDto = AusenciaDto & { motivoRecusa: string | null };

// Campos lidos do banco (observacao e motivoRecusa ainda cifrados).
export const SELECAO_AUSENCIA = {
  id: true,
  vinculoId: true,
  tipo: true,
  inicio: true,
  fim: true,
  situacao: true,
  origem: true,
  observacao: true,
  motivoRecusa: true,
  abonoDias: true,
  especie: true,
  criadoEm: true,
  decididoEm: true,
} as const;

export type LinhaAusencia = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: Date;
  fim: Date;
  situacao: string;
  origem: string;
  observacao: string | null;
  motivoRecusa: string | null;
  abonoDias: number | null;
  especie: string | null;
  criadoEm: Date;
  decididoEm: Date | null;
};

export function ausenciaParaDto(
  linha: LinhaAusencia,
  observacaoClara: string | null,
  especieClara: string | null,
): AusenciaDto {
  const inicio = linha.inicio.toISOString().slice(0, 10);
  const fim = linha.fim.toISOString().slice(0, 10);
  return {
    id: linha.id,
    vinculoId: linha.vinculoId,
    tipo: linha.tipo as TipoAusencia,
    inicio,
    fim,
    dias: diasCorridos(inicio, fim),
    situacao: linha.situacao as SituacaoAusencia,
    origem: linha.origem as OrigemAusencia,
    observacao: observacaoClara,
    abonoDias: linha.abonoDias,
    especie: especieClara,
    criadoEm: linha.criadoEm.toISOString(),
    decididoEm: linha.decididoEm?.toISOString() ?? null,
  };
}

export function pedidoParaDto(
  linha: LinhaAusencia,
  observacaoClara: string | null,
  motivoClaro: string | null,
  especieClara: string | null,
): PedidoDto {
  return {
    ...ausenciaParaDto(linha, observacaoClara, especieClara),
    motivoRecusa: motivoClaro,
  };
}
