import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class ConfiguracaoLembretesDto {
  @IsBoolean()
  ativo!: boolean;

  @IsIn(['EMAIL', 'WHATSAPP'])
  canal!: 'EMAIL' | 'WHATSAPP';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(30, { each: true })
  dias!: number[];

  @IsInt()
  @Min(1)
  @Max(30)
  repetirACadaDias!: number;

  @Matches(/^(0[89]|1[0-8]):00$/)
  hora!: string;
}
