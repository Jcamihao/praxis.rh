import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ItemModeloDto } from '../modelos/item-modelo.dto';
import type { PerfilContabil } from './perfil-contabil.regras';

export type EmpresaDto = {
  id: string;
  nome: string;
  cnpj: string;
  criadoEm: string;
};

export type EmpresaDetalheDto = EmpresaDto & { perfilContabil: PerfilContabil };

export class CriarEmpresaDto {
  // Espacos nas pontas saem antes de validar: nome so com espacos vira vazio e e recusado.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  nome!: string;

  // Mascara e espacos sao aceitos; o service confere digitos e digitos verificadores (422).
  @IsString()
  @MaxLength(32)
  cnpj!: string;
}

export class ListarEmpresasDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limite = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina = 1;
}

// Lista vazia passa aqui e vira 422 no service (contrato 5.5).
export class SubstituirModeloDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ItemModeloDto)
  itens!: ItemModeloDto[];
}
