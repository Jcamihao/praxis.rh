import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  chavePixValida,
  TIPOS_CHAVE_PIX,
  type TipoChavePix,
} from './regras/chave-destino';

const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;
const HORA_FORMATO = /^([01]\d|2[0-3]):[0-5]\d$/;

// Valores em CENTAVOS inteiros (contrato da folha): nada de float na API.
export class SalarioDto {
  @Type(() => Number)
  @IsInt({ message: 'valorCentavos invalido' })
  @Min(1, { message: 'valorCentavos invalido' })
  @Max(100_000_000, { message: 'valorCentavos invalido' })
  valorCentavos!: number;

  @Transform(aparado)
  @Matches(DATA_FORMATO, { message: 'desde invalido' })
  desde!: string;
}

export class PencaoDto {
  @IsIn(['PERCENTUAL', 'FIXO'], { message: 'pencao invalida' })
  tipo!: 'PERCENTUAL' | 'FIXO';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pencao invalida' })
  @Min(1, { message: 'pencao invalida' })
  @Max(10_000, { message: 'pencao invalida' })
  percentualBps?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pencao invalida' })
  @Min(1, { message: 'pencao invalida' })
  @Max(10_000_000, { message: 'pencao invalida' })
  valorCentavos?: number;
}

// Chave de destino informativa: a empresa paga fora do app. Cifrada junto com o bloco bancario.
export class ChavePixDto {
  @IsIn(TIPOS_CHAVE_PIX, { message: 'chave invalida' })
  tipo!: TipoChavePix;

  @Transform(aparado)
  @IsString({ message: 'chave invalida' })
  @MaxLength(77, { message: 'chave invalida' })
  @ValidateBy({
    name: 'chaveValidaParaTipo',
    validator: {
      validate: (valor, args) =>
        typeof valor === 'string' &&
        chavePixValida((args?.object as ChavePixDto).tipo, valor),
      defaultMessage: () => 'chave invalida',
    },
  })
  valor!: string;
}

// Informativo de DESTINO do pagamento (quem paga é a empresa/contador, fora do app). Cifrado.
export class DadosBancariosDto {
  @Transform(aparado)
  @IsString({ message: 'banco invalido' })
  @MinLength(1)
  @MaxLength(30)
  banco!: string;

  @Transform(aparado)
  @IsString({ message: 'agencia invalida' })
  @MinLength(1)
  @MaxLength(20)
  agencia!: string;

  @Transform(aparado)
  @IsString({ message: 'conta invalida' })
  @MinLength(1)
  @MaxLength(30)
  conta!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ChavePixDto)
  chavePix?: ChavePixDto;
}

export class DependenteDto {
  // Id presente = atualizar; ausente = novo. A lista do PUT substitui o conjunto ativo.
  @IsOptional()
  @IsUUID('all', { message: 'id invalido' })
  id?: string;

  @Transform(aparado)
  @IsString({ message: 'nome invalido' })
  @MinLength(3, { message: 'nome invalido' })
  @MaxLength(120, { message: 'nome invalido' })
  nome!: string;

  @Transform(aparado)
  @Matches(/^\d{11}$/, { message: 'cpf invalido' })
  cpf!: string;

  @IsOptional()
  @IsBoolean({ message: 'paraIrrf invalido' })
  paraIrrf?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'paraSalarioFamilia invalido' })
  paraSalarioFamilia?: boolean;

  @Transform(aparado)
  @Matches(DATA_FORMATO, { message: 'desde invalido' })
  desde!: string;
}

// PUT completo e idempotente do mestre. Pencao/dadosBancarios: ausente = nao toca; null = limpa.
export class GravarMestreDto {
  @Transform(aparado)
  @Matches(/^\d{6}$/, { message: 'cbo invalido' })
  cbo!: string;

  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'sindicato invalido' })
  @MaxLength(120, { message: 'sindicato invalido' })
  sindicato?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'minutosMensais invalido' })
  @Min(60, { message: 'minutosMensais invalido' })
  @Max(20_000, { message: 'minutosMensais invalido' })
  minutosMensais?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'adicionalHe50Bps invalido' })
  @Min(0)
  @Max(20_000, { message: 'adicionalHe50Bps invalido' })
  adicionalHe50Bps?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'adicionalHe100Bps invalido' })
  @Min(0)
  @Max(20_000, { message: 'adicionalHe100Bps invalido' })
  adicionalHe100Bps?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'adicionalNoturnoBps invalido' })
  @Min(0)
  @Max(20_000, { message: 'adicionalNoturnoBps invalido' })
  adicionalNoturnoBps?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'horaNoturnaMinutos invalido' })
  @Min(20, { message: 'horaNoturnaMinutos invalido' })
  @Max(60, { message: 'horaNoturnaMinutos invalido' })
  horaNoturnaMinutos?: number;

  @IsOptional()
  @Transform(aparado)
  @Matches(HORA_FORMATO, { message: 'noturnoDas invalido' })
  noturnoDas?: string;

  @IsOptional()
  @Transform(aparado)
  @Matches(HORA_FORMATO, { message: 'noturnoAte invalido' })
  noturnoAte?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limiteHeMensalMinutos invalido' })
  @Min(1)
  @Max(20_000, { message: 'limiteHeMensalMinutos invalido' })
  limiteHeMensalMinutos?: number;

  // Teto mensal de HE (separado da faixa de 50%). null limpa; 0 e valido (nenhuma HE permitida).
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'tetoHeMensalMinutos invalido' })
  @Min(0, { message: 'tetoHeMensalMinutos invalido' })
  @Max(44_640, { message: 'tetoHeMensalMinutos invalido' })
  tetoHeMensalMinutos?: number | null;

  // Banco de horas: ausente mantem o valor atual; null e recusado (coluna nao anulavel).
  @ValidateIf((_, valor) => valor !== undefined)
  @IsBoolean({ message: 'usaBancoDeHoras invalido' })
  usaBancoDeHoras?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'insalubridadeBps invalido' })
  @Min(0)
  @Max(10_000, { message: 'insalubridadeBps invalido' })
  insalubridadeBps?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'periculosidadeBps invalido' })
  @Min(0)
  @Max(10_000, { message: 'periculosidadeBps invalido' })
  periculosidadeBps?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => SalarioDto)
  salario?: SalarioDto;

  // null limpa (o @IsOptional do class-validator deixa null passar sem validar o ninho).
  @IsOptional()
  @ValidateNested()
  @Type(() => PencaoDto)
  pencao?: PencaoDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => DadosBancariosDto)
  dadosBancarios?: DadosBancariosDto | null;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => DependenteDto)
  dependentes?: DependenteDto[];

  @IsOptional()
  @IsInt({ message: 'vtValorCentavos invalido' })
  @Min(0, { message: 'vtValorCentavos invalido' })
  @Max(Number.MAX_SAFE_INTEGER, { message: 'vtValorCentavos invalido' })
  vtValorCentavos?: number | null;

  @IsOptional()
  @IsInt({ message: 'beneficioValorCentavos invalido' })
  @Min(0, { message: 'beneficioValorCentavos invalido' })
  @Max(Number.MAX_SAFE_INTEGER, { message: 'beneficioValorCentavos invalido' })
  beneficioValorCentavos?: number | null;

  // Convencao escolhida para o calculo (null = seguir so a lei da empresa). O service confere que
  // a convenio existe, e da mesma empresa do vinculo.
  @IsOptional()
  @IsUUID('all', { message: 'convencaoFolhaId invalido' })
  convencaoFolhaId?: string | null;
}

// POST /folha/mestres (16b): mestre nasce da admissao do vinculo. O cbo e o unico dado obrigatorio
// que nem o candidato nem a empresa guardam: quem gera fornece (decisao D1 do contrato).
export class GerarMestreDto {
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId!: string;

  @Transform(aparado)
  @Matches(/^\d{6}$/, { message: 'cbo invalido' })
  cbo!: string;
}
