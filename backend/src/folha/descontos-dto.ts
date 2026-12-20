import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TIPOS_DESCONTO, type TipoDesconto } from './regras/descontos';

export class CriarDescontoDto {
  @IsUUID()
  competenciaId!: string;

  @IsUUID()
  vinculoId!: string;

  @IsIn(TIPOS_DESCONTO)
  tipo!: TipoDesconto;

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  valorCentavos!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  descricao?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'autorizacaoEm invalida' })
  autorizacaoEm!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  autorizacaoRef!: string;
}

export class ListarDescontosDto {
  @IsUUID()
  competenciaId!: string;

  @IsOptional()
  @IsUUID()
  vinculoId?: string;
}
