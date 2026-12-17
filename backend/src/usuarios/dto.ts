import { Transform } from 'class-transformer';
import { applyDecorators } from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import { EMAIL_FORMATO, normalizarEmail } from '../comum/validacao';
import { MODULOS, type Modulo } from '../modulos/modulos.service';

// Opcional. Ausente = sem restricao (todos os contratados). Null nao e aceito. Lista fechada, sem repetir.
const ModulosDoUsuario = () =>
  applyDecorators(
    ValidateIf((_, valor) => valor !== undefined),
    IsArray(),
    ArrayMaxSize(MODULOS.length),
    ArrayUnique(),
    IsIn(MODULOS, { each: true }),
  );

// Sem caractere de controle (0x00-0x1F e 0x7F): nome vai para tela e e-mail.
const SemControle = () =>
  ValidateBy({
    name: 'semControle',
    validator: {
      validate: (valor: unknown) =>
        typeof valor === 'string' &&
        ![...valor].some(
          (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
        ),
      defaultMessage: () => 'nome com caractere de controle',
    },
  });

export class CriarUsuarioDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  @SemControle()
  nome!: string;

  @Transform(({ value }: { value: unknown }) => normalizarEmail(value))
  @IsString()
  @MaxLength(254)
  @Matches(EMAIL_FORMATO)
  email!: string;

  @IsIn(['ADMIN', 'ANALISTA'])
  papel!: 'ADMIN' | 'ANALISTA';

  @ModulosDoUsuario()
  modulos?: Modulo[];
}

// So desativar (ativo: false). Reativar nao existe nesta fatia.
export class AlterarUsuarioDto {
  @ValidateIf((_, valor) => valor !== undefined)
  @IsIn(['ADMIN', 'ANALISTA'])
  papel?: 'ADMIN' | 'ANALISTA';

  @ValidateIf((_, valor) => valor !== undefined)
  @IsIn([false])
  ativo?: false;

  @ModulosDoUsuario()
  modulos?: Modulo[];
}
