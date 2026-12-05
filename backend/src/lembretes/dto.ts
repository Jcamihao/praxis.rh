import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';

// Espacos nas pontas saem antes de validar (titulo so com espacos vira vazio e e recusado).
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

// Formato AAAA-MM-DD aqui; data inexistente (2026-02-30) e recusada no service, com a mesma mensagem.
export class CriarLembreteDto {
  @Transform(aparado)
  @IsString({ message: 'titulo invalido' })
  @Length(1, 120, { message: 'titulo deve ter de 1 a 120 caracteres' })
  titulo!: string;

  @IsString({ message: 'venceEm invalido' })
  @Matches(DATA_FORMATO, { message: 'venceEm invalido' })
  venceEm!: string;

  @IsOptional()
  @IsUUID('all', { message: 'admissaoId invalido' })
  admissaoId?: string;
}

// Ao menos um campo: a checagem e do service (corpo vazio = 400). ValidateIf faz null ser recusado.
export class AtualizarLembreteDto {
  @ValidateIf((o: AtualizarLembreteDto) => o.titulo !== undefined)
  @Transform(aparado)
  @IsString({ message: 'titulo invalido' })
  @Length(1, 120, { message: 'titulo deve ter de 1 a 120 caracteres' })
  titulo?: string;

  @ValidateIf((o: AtualizarLembreteDto) => o.venceEm !== undefined)
  @IsString({ message: 'venceEm invalido' })
  @Matches(DATA_FORMATO, { message: 'venceEm invalido' })
  venceEm?: string;
}

export const SITUACOES_LISTA = ['ABERTOS', 'CONCLUIDOS', 'TODOS'] as const;
export type SituacaoLista = (typeof SITUACOES_LISTA)[number];

export class ListarLembretesDto {
  @IsOptional()
  @IsIn(SITUACOES_LISTA, { message: 'situacao invalida' })
  situacao?: SituacaoLista;

  @IsOptional()
  @IsUUID('all', { message: 'admissaoId invalido' })
  admissaoId?: string;

  @IsOptional()
  @Matches(DATA_FORMATO, { message: 'ate invalido' })
  ate?: string;
}
