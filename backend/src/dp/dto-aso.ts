import {
  IsBase64,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { RESULTADOS_ASO, TIPOS_ASO } from './campos-aso';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class CriarAsoDto {
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId!: string;

  @IsIn(TIPOS_ASO, { message: 'tipo invalido' })
  tipo!: (typeof TIPOS_ASO)[number];

  @Matches(DIA, { message: 'realizadaEm invalido' })
  realizadaEm!: string;

  @IsIn(RESULTADOS_ASO, { message: 'resultado invalido' })
  resultado!: (typeof RESULTADOS_ASO)[number];

  @IsString({ message: 'emissor invalido' })
  @MaxLength(120, { message: 'emissor deve ter ate 120 caracteres' })
  emissor!: string;

  @IsOptional()
  @IsString({ message: 'observacao invalida' })
  @MaxLength(300, { message: 'observacao deve ter ate 300 caracteres' })
  observacao?: string;

  @IsOptional()
  @IsUUID('all', { message: 'corrigindoId invalido' })
  corrigindoId?: string;
}

export class ListarAsosDto {
  @IsOptional()
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId?: string;

  @IsOptional()
  @IsIn(TIPOS_ASO, { message: 'tipo invalido' })
  tipo?: (typeof TIPOS_ASO)[number];

  @IsOptional()
  @IsIn(['30', '15', '7'], { message: 'janela invalida' })
  janela?: '30' | '15' | '7';
}

export class AnexarAsoDto {
  @IsBase64({}, { message: 'conteudo invalido' })
  conteudoBase64!: string;
}
