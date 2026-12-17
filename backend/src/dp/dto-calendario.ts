import { IsIn, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { ESTADOS_OBRIGACAO, type EstadoObrigacao } from './regras/calendario';

// Body do PUT de estado (calendario de obrigacoes, DP fase 3 bloco E).
export class EstadoObrigacaoDto {
  @IsIn(ESTADOS_OBRIGACAO, { message: 'estado invalido' })
  estado!: EstadoObrigacao;
}

// Body do PUT de responsavel: campo ausente = mantem; null = limpa.
export class ResponsavelObrigacaoDto {
  @IsOptional()
  @ValidateIf((o: ResponsavelObrigacaoDto) => o.responsavelId !== null)
  @IsUUID('all', { message: 'responsavelId invalido' })
  responsavelId?: string | null;

  @IsOptional()
  @ValidateIf((o: ResponsavelObrigacaoDto) => o.substitutoId !== null)
  @IsUUID('all', { message: 'substitutoId invalido' })
  substitutoId?: string | null;
}
