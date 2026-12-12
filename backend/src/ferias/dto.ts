import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ABONO_MAXIMO_DIAS,
  ESPECIES_LICENCA,
  type EspecieLicenca,
  SITUACOES_AUSENCIA,
  type SituacaoAusencia,
  TAMANHO_MOTIVO_RECUSA,
  TAMANHO_OBSERVACAO,
  TIPOS_AUSENCIA,
  type TipoAusencia,
} from './regras';

// Espacos nas pontas saem antes de validar.
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;
const MES_FORMATO = /^\d{4}-(0[1-9]|1[0-2])$/;

// Formato AAAA-MM-DD aqui; data inexistente (2026-02-30) e recusada no service, sem ecoar o valor.
// Observacao: texto livre, mas NUNCA CID nem diagnostico (ver docs/CONTRATO-FERIAS.md).
export class CriarAusenciaDto {
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId!: string;

  @IsIn(TIPOS_AUSENCIA, { message: 'tipo invalido' })
  tipo!: TipoAusencia;

  @IsString({ message: 'inicio invalido' })
  @Matches(DATA_FORMATO, { message: 'inicio invalido' })
  inicio!: string;

  @IsString({ message: 'fim invalido' })
  @Matches(DATA_FORMATO, { message: 'fim invalido' })
  fim!: string;

  @IsOptional()
  @IsInt({ message: 'abonoDias invalido' })
  @Min(0, { message: 'abonoDias invalido' })
  @Max(ABONO_MAXIMO_DIAS, { message: 'abonoDias invalido' })
  abonoDias?: number;

  @IsOptional()
  @IsIn(ESPECIES_LICENCA, { message: 'especie invalida' })
  especie?: EspecieLicenca;

  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'observacao invalida' })
  @MaxLength(TAMANHO_OBSERVACAO, {
    message: `observacao deve ter ate ${TAMANHO_OBSERVACAO} caracteres`,
  })
  observacao?: string;
}

// Ao menos um campo: a checagem e do service (corpo vazio = 400). null em observacao limpa o texto.
export class AtualizarAusenciaDto {
  @IsOptional()
  @IsString({ message: 'inicio invalido' })
  @Matches(DATA_FORMATO, { message: 'inicio invalido' })
  inicio?: string;

  @IsOptional()
  @IsString({ message: 'fim invalido' })
  @Matches(DATA_FORMATO, { message: 'fim invalido' })
  fim?: string;

  @IsOptional()
  @IsInt({ message: 'abonoDias invalido' })
  @Min(0, { message: 'abonoDias invalido' })
  @Max(ABONO_MAXIMO_DIAS, { message: 'abonoDias invalido' })
  abonoDias?: number | null;

  @IsOptional()
  @IsIn(ESPECIES_LICENCA, { message: 'especie invalida' })
  especie?: EspecieLicenca | null;

  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'observacao invalida' })
  @MaxLength(TAMANHO_OBSERVACAO, {
    message: `observacao deve ter ate ${TAMANHO_OBSERVACAO} caracteres`,
  })
  observacao?: string | null;
}

export class ListarAusenciasDto {
  @IsOptional()
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId?: string;

  @IsOptional()
  @IsIn(TIPOS_AUSENCIA, { message: 'tipo invalido' })
  tipo?: TipoAusencia;

  @IsOptional()
  @IsIn(SITUACOES_AUSENCIA, { message: 'situacao invalida' })
  situacao?: SituacaoAusencia;

  @IsOptional()
  @Matches(DATA_FORMATO, { message: 'de invalido' })
  de?: string;

  @IsOptional()
  @Matches(DATA_FORMATO, { message: 'ate invalido' })
  ate?: string;
}

// Calendario: `mes` (formato antigo) OU `de` + `ate` (janela). A combinacao e checada em modoDoCalendario.
export class CalendarioDto {
  @IsOptional()
  @Matches(MES_FORMATO, { message: 'mes invalido' })
  mes?: string;

  @IsOptional()
  @Matches(DATA_FORMATO, { message: 'de invalido' })
  de?: string;

  @IsOptional()
  @Matches(DATA_FORMATO, { message: 'ate invalido' })
  ate?: string;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}

// Filtro dos pedidos: PEDIDA (padrao), RECUSADA ou TODAS (todas as situacoes de pedido, inclusive aceitas).
export const SITUACOES_PEDIDO_FILTRO = ['PEDIDA', 'RECUSADA', 'TODAS'] as const;
export type SituacaoPedidoFiltro = (typeof SITUACOES_PEDIDO_FILTRO)[number];

export class ListarPedidosDto {
  @IsOptional()
  @IsIn(SITUACOES_PEDIDO_FILTRO, { message: 'situacao invalida' })
  situacao?: SituacaoPedidoFiltro;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}

// Recusa: motivo opcional. Vazio ou null = sem motivo. O texto nunca volta em erro.
export class RecusarPedidoDto {
  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'motivo invalido' })
  @MaxLength(TAMANHO_MOTIVO_RECUSA, {
    message: `motivo deve ter ate ${TAMANHO_MOTIVO_RECUSA} caracteres`,
  })
  motivo?: string | null;
}

export class ResumoAusenciasDto {
  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}

export class SaldosAusenciasDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limite invalido' })
  @Min(1, { message: 'limite invalido' })
  @Max(50, { message: 'limite invalido' })
  limite?: number;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}
