import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsUUID, Max, Min } from 'class-validator';

export class ProgressaoDecimoDto {
  @IsUUID()
  empresaClienteId!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1000)
  @Max(9999)
  ano!: number;
}

// Lançamento de parcela do 13º fora da folha do mês. A dupla (vínculo, ano, parcela) é única:
// repetir dá 409. O ano aceita qualquer ano de calendário; a média vem das competências
// FECHADAS daquele ano.
export class LancarParcelaDecimoDto {
  @IsUUID()
  vinculoId!: string;

  @IsInt()
  @Min(1000)
  @Max(9999)
  ano!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^[12]$/.test(value) ? Number(value) : value,
  )
  @IsIn([1, 2])
  parcela!: number;
}

export class CustosEmpresaDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1000)
  @Max(9999)
  ano!: number;
}
