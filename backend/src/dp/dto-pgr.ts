import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { GRAUS_RISCO } from './campos-pgr';

export class CriarPgrDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;

  @IsOptional()
  @IsString({ message: 'cargo invalido' })
  @MaxLength(120, { message: 'cargo deve ter ate 120 caracteres' })
  cargo?: string;

  @IsIn(GRAUS_RISCO, { message: 'risco invalido' })
  risco!: (typeof GRAUS_RISCO)[number];

  @IsString({ message: 'agentes invalido' })
  @MaxLength(500, { message: 'agentes deve ter ate 500 caracteres' })
  agentes!: string;
}

export class AtualizarPgrDto {
  @IsOptional()
  @IsIn(GRAUS_RISCO, { message: 'risco invalido' })
  risco?: (typeof GRAUS_RISCO)[number];

  @IsOptional()
  @IsString({ message: 'agentes invalido' })
  @MaxLength(500, { message: 'agentes deve ter ate 500 caracteres' })
  agentes?: string;
}

export class ListarPgrDto {
  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}
