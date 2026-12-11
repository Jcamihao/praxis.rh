import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { CODIGOS_PERIODICIDADE } from './regras/periodicidade';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class CriarOverridePeriodicidadeDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;

  @IsIn(CODIGOS_PERIODICIDADE, { message: 'codigo invalido' })
  codigo!: (typeof CODIGOS_PERIODICIDADE)[number];

  @Matches(DIA, { message: 'vigenteDesde invalido' })
  vigenteDesde!: string;
}

export class ListarOverridesDto {
  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}
