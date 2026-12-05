import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  SITUACOES_AUSENCIA,
  type SituacaoAusencia,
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

export class CalendarioDto {
  @Matches(MES_FORMATO, { message: 'mes invalido' })
  mes!: string;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}
