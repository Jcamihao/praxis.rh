import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class ListarChecklistsDto {
  @IsOptional()
  @IsIn(['ADMISSAO', 'DESLIGAMENTO'], { message: 'evento invalido' })
  evento?: 'ADMISSAO' | 'DESLIGAMENTO';
}

export class MarcarPassoDto {
  @IsBoolean({ message: 'feito invalido' })
  feito!: boolean;
}
