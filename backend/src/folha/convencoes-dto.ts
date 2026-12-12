import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

// Parametros vao como objeto livre aqui (a validacao fechada contra ParametrosConvencao e do
// service, que devolve 422 com mensagem propria para chave desconhecida ou valor fora da faixa).
export class ConvencaoDto {
  @Transform(aparado)
  @IsString({ message: 'nome invalido' })
  @MinLength(3, { message: 'nome invalido' })
  @MaxLength(120, { message: 'nome invalido' })
  nome!: string;

  @Matches(DATA_FORMATO, { message: 'de invalido' })
  de!: string;

  @IsOptional()
  @Transform(aparado)
  @Matches(DATA_FORMATO, { message: 'ate invalido' })
  ate?: string;

  @IsObject({ message: 'parametros invalidos' })
  parametros!: Record<string, unknown>;

  @IsOptional()
  @IsUUID('all', { message: 'arquivoId invalido' })
  arquivoId?: string;
}

export class CriarConvencaoDto extends ConvencaoDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;
}

// PUT nao troca a empresa (chave do cadastro). O PUT substitui o conteudo inteiro dos
// parametros; `ate` ausente = convencao aberta.
export class AtualizarConvencaoDto extends ConvencaoDto {}

// Filtro opcional da listagem.
export class ListarConvencoesQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}
