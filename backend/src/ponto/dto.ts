import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

// Espacos nas pontas saem antes de validar (texto so com espacos vira vazio e e recusado).
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Numero vindo da query chega como texto: converte antes de validar (so digitos).
const numeroDaQuery = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

const HORA_FORMATO = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

export class EmpresaQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}

export class MesQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, { message: 'mes invalido' })
  mes?: string;
}

// Config do registro por excecao (CLT art. 74 par. 4o). A declaracao guarda o acordo escrito ou a
// norma coletiva que autoriza o regime (a "forma" exigida pelo par. 4o); e obrigatoria para ativar.
export class ExcecaoConfigDto {
  @IsBoolean()
  ativo!: boolean;

  // Obrigatoria para ativar (checada no service); desligar nao pede nada alem de ativo: false.
  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'declaracao invalida' })
  @Length(10, 500, { message: 'declaracao deve ter entre 10 e 500 caracteres' })
  declaracao?: string;
}

export class AnoQueryDto {
  @IsOptional()
  @Transform(numeroDaQuery)
  @IsInt({ message: 'ano invalido' })
  @Min(2000, { message: 'ano invalido' })
  @Max(2100, { message: 'ano invalido' })
  ano?: number;
}

// Quatro batidas. saida nula = dia em aberto; intervalo exige as duas pontas (checa o service).
export class GravarMarcacaoDto {
  @Matches(HORA_FORMATO, { message: 'entrada invalida' })
  entrada!: string;

  @IsOptional()
  @Matches(HORA_FORMATO, { message: 'saidaIntervalo invalida' })
  saidaIntervalo?: string | null;

  @IsOptional()
  @Matches(HORA_FORMATO, { message: 'retornoIntervalo invalido' })
  retornoIntervalo?: string | null;

  @IsOptional()
  @Matches(HORA_FORMATO, { message: 'saida invalida' })
  saida?: string | null;

  @IsOptional()
  @IsString({ message: 'observacao invalida' })
  @MaxLength(300, { message: 'observacao deve ter ate 300 caracteres' })
  observacao?: string | null;

  @IsOptional()
  @IsBoolean({ message: 'ajustada invalido' })
  ajustada?: boolean;
}

export class JornadaDto {
  @Matches(HORA_FORMATO, { message: 'entradaPrevista invalida' })
  entradaPrevista!: string;

  @IsInt({ message: 'jornada fora da faixa' })
  @Min(60, { message: 'jornada fora da faixa' })
  @Max(720, { message: 'jornada fora da faixa' })
  jornadaDiariaMin!: number;

  @IsArray({ message: 'diasUteis invalido' })
  @ArrayMinSize(1, { message: 'diasUteis invalido' })
  @ArrayMaxSize(7, { message: 'diasUteis invalido' })
  @ArrayUnique({ message: 'diasUteis invalido' })
  @IsInt({ each: true, message: 'diasUteis invalido' })
  @Min(0, { each: true, message: 'diasUteis invalido' })
  @Max(6, { each: true, message: 'diasUteis invalido' })
  diasUteis!: number[];
}

export class FeriadoDto {
  @Matches(DATA_FORMATO, { message: 'dia invalido' })
  dia!: string;

  @Transform(aparado)
  @IsString({ message: 'nome invalido' })
  @Length(1, 80, { message: 'nome deve ter de 1 a 80 caracteres' })
  nome!: string;
}

export class AjusteBancoDto {
  @Matches(DATA_FORMATO, { message: 'dia invalido' })
  dia!: string;

  @IsInt({ message: 'minutos invalido' })
  @Min(-720, { message: 'minutos invalido' })
  @Max(720, { message: 'minutos invalido' })
  @NotEquals(0, { message: 'minutos invalido' })
  minutos!: number;

  @Transform(aparado)
  @IsString({ message: 'motivo invalido' })
  @Length(1, 200, { message: 'motivo deve ter de 1 a 200 caracteres' })
  motivo!: string;
}
