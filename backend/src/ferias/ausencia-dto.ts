import {
  diasCorridos,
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
  observacao: string | null;
  criadoEm: string;
};

// Campos lidos do banco (observacao ainda cifrada).
export const SELECAO_AUSENCIA = {
  id: true,
  vinculoId: true,
  tipo: true,
  inicio: true,
  fim: true,
  situacao: true,
  observacao: true,
  criadoEm: true,
} as const;

export type LinhaAusencia = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: Date;
  fim: Date;
  situacao: string;
  observacao: string | null;
  criadoEm: Date;
};

export function ausenciaParaDto(
  linha: LinhaAusencia,
  observacaoClara: string | null,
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
    observacao: observacaoClara,
    criadoEm: linha.criadoEm.toISOString(),
  };
}
