import { Transform } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

const numeroDaQuery = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

export class VisaoFolhaQueryDto {
  @Transform(numeroDaQuery)
  @IsInt()
  @Min(2000)
  @Max(2100)
  ano!: number;

  @Transform(numeroDaQuery)
  @IsInt()
  @Min(1)
  @Max(12)
  mes!: number;
}
