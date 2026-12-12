import { IsInt, IsOptional, Matches, IsUUID, Max, Min } from 'class-validator';

export class CriarAdiantamentoDto {
  @IsUUID()
  vinculoId!: string;

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  valorCentavos!: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'diaPlanejado invalido' })
  diaPlanejado?: string;
}
