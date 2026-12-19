import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// Query da serie de indicadores: meses para tras (ausente = padrao do servico; o teto
// tambem e guardado la). Fora disso e 400 na porta.
export class IndicadoresQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'meses deve ser inteiro' })
  @Min(1, { message: 'meses deve ser >= 1' })
  @Max(36, { message: 'meses deve ser <= 36' })
  meses?: number;
}
