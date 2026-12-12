import {
  IsBoolean,
  IsIn,
  IsInt,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

export const TIPOS_RESCISAO = [
  'SEM_JUSTA_CAUSA',
  'JUSTA_CAUSA',
  'PEDIDO',
  'ACORDO',
] as const;

export const AVISOS_RESCISAO = ['TRABALHADO', 'INDENIZADO', 'NINGUEM'] as const;

// Entrada comum de /rescisoes/simular e /rescisoes. O aviso é o campo que o dono decidiu
// guardar no JSON do cálculo (AvisoPrevio não tem tabela própria nesta fase).
export class RescisaoDto {
  @IsUUID()
  vinculoId!: string;

  @IsIn(TIPOS_RESCISAO)
  tipo!: (typeof TIPOS_RESCISAO)[number];

  @IsIn(AVISOS_RESCISAO)
  aviso!: (typeof AVISOS_RESCISAO)[number];

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'data de desligamento invalida' })
  dataDesligamento!: string;

  // Dias do mês do desligamento que entram como saldo de salário (aviso trabalhado já somado aqui).
  @IsInt()
  @Min(0)
  @Max(30)
  saldoSalariosDias!: number;

  @IsInt()
  @Min(0)
  feriasVencidasDias!: number;

  @IsBoolean()
  feriasVencidasForaDoConcessivo!: boolean;

  @IsInt()
  @Min(0)
  @Max(12)
  avosFeriasProporcionais!: number;

  // Saldo de FGTS copiado do extrato: o sistema não guarda depósitos (decisão da task 9).
  @IsInt()
  @Min(0)
  saldoFgtsCentavos!: number;
}
