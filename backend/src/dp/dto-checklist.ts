import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class ListarChecklistsDto {
  @IsOptional()
  @IsIn(['ADMISSAO'], { message: 'evento invalido' })
  evento?: 'ADMISSAO';
}

export class MarcarPassoDto {
  @IsBoolean({ message: 'feito invalido' })
  feito!: boolean;
}
