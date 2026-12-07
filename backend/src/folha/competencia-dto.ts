import { Transform } from 'class-transformer';
import { Allow, IsInt, IsUUID, Max, Min } from 'class-validator';
import type { PatchConsolidacao, SnapshotConsolidado } from './regras/entrada';

export class AbrirCompetenciaDto {
  @IsUUID()
  empresaClienteId!: string;

  @IsInt()
  @Min(1000)
  @Max(9999)
  ano!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  mes!: number;
}

export class ListarCompetenciasDto {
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

// A validação de domínio é feita após aplicar os campos ao snapshot persistido.
export class CorrigirConsolidacaoDto implements PatchConsolidacao {
  @Allow()
  horasTrabalhadasMinutos?: number;

  @Allow()
  minutosHe50?: number;

  @Allow()
  minutosHe100?: number;

  @Allow()
  minutosNoturnos?: number;

  @Allow()
  faltasInjustificadas?: number;

  @Allow()
  faltasComAtestado?: number;

  @Allow()
  atrasosMinutos?: number;

  @Allow()
  bancoHorasMinutos?: number;

  @Allow()
  dsrMinutos?: number;

  @Allow()
  diasUteisMes?: number;

  @Allow()
  diasUteisTrabalhados?: number;

  @Allow()
  ferias?: SnapshotConsolidado['ferias'];

  @Allow()
  afastamentos?: SnapshotConsolidado['afastamentos'];
}
