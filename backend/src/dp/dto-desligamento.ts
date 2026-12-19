import { IsIn, IsUUID, Matches, ValidateIf } from 'class-validator';
import {
  ESTADOS_DESLIGAMENTO,
  MOTIVOS_DESLIGAMENTO,
  type EstadoDesligamento,
  type MotivoDesligamento,
} from './regras/desligamento';

export class PainelDesligamentosDto {
  @IsUUID('all', { message: 'empresaId invalido' })
  empresaId!: string;
}

// Body do PUT de motivo: null limpa o motivo; fora do enum e 400.
export class MotivoDesligamentoDto {
  @ValidateIf((o: MotivoDesligamentoDto) => o.motivo !== null)
  @IsIn(MOTIVOS_DESLIGAMENTO, { message: 'motivo invalido' })
  motivo!: MotivoDesligamento | null;
}

// Body do PUT de pagamento: null limpa a data; senao dia civil AAAA-MM-DD.
export class PagamentoDesligamentoDto {
  @ValidateIf((o: PagamentoDesligamentoDto) => o.pagoEm !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'pagoEm invalido' })
  pagoEm!: string | null;
}

export class EstadoDesligamentoDto {
  @IsIn(ESTADOS_DESLIGAMENTO, { message: 'estado invalido' })
  estado!: EstadoDesligamento;
}
