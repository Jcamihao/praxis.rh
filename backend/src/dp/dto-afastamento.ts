import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { ESPECIES_AFASTAMENTO } from './regras/prazos';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class CriarAfastamentoDto {
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId!: string;

  @IsIn(ESPECIES_AFASTAMENTO, { message: 'especie invalida' })
  especie!: (typeof ESPECIES_AFASTAMENTO)[number];

  @Matches(DIA, { message: 'inicio invalido' })
  inicio!: string;

  @IsOptional()
  @Matches(DIA, { message: 'fim invalido' })
  fim?: string;

  @IsOptional()
  @IsString({ message: 'observacao invalida' })
  @MaxLength(500, { message: 'observacao deve ter ate 500 caracteres' })
  observacao?: string;

  @IsOptional()
  @IsUUID('all', { message: 'ausenciaOrigemId invalido' })
  ausenciaOrigemId?: string;
}

export class ListarAfastamentosDto {
  @IsOptional()
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId?: string;

  @IsOptional()
  @IsIn(['aberto', 'fechado'], { message: 'estado invalido' })
  estado?: 'aberto' | 'fechado';
}

export class ProrrogarAfastamentoDto {
  @Matches(DIA, { message: 'inicio invalido' })
  inicio!: string;

  @Matches(DIA, { message: 'fim invalido' })
  fim!: string;
}

export class EncerrarAfastamentoDto {
  @Matches(DIA, { message: 'fim invalido' })
  fim!: string;
}
