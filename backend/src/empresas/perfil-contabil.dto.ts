import {
  IsIn,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import {
  GRAU_RISCO_MAXIMO,
  GRAU_RISCO_MINIMO,
  normalizarFap,
  REGIMES_TRIBUTARIOS,
  type RegimeTributario,
} from './perfil-contabil.regras';

// null limpa o campo e ausente mantem: so valida quando ha valor.
const informado = (_objeto: unknown, valor: unknown) =>
  valor !== undefined && valor !== null;

const FapValido = () =>
  ValidateBy({
    name: 'fapValido',
    validator: {
      validate: (valor: unknown) => normalizarFap(valor) !== null,
      defaultMessage: () => 'fap invalido',
    },
  });

export class PerfilContabilDto {
  @ValidateIf(informado)
  @IsIn(REGIMES_TRIBUTARIOS, { message: 'regimeTributario invalido' })
  regimeTributario?: RegimeTributario | null;

  @ValidateIf(informado)
  @IsInt({ message: 'grauRisco invalido' })
  @Min(GRAU_RISCO_MINIMO, { message: 'grauRisco invalido' })
  @Max(GRAU_RISCO_MAXIMO, { message: 'grauRisco invalido' })
  grauRisco?: number | null;

  @ValidateIf(informado)
  @FapValido()
  fap?: number | string | null;

  @ValidateIf(informado)
  @IsUUID(undefined, { message: 'convencaoPadraoId invalido' })
  convencaoPadraoId?: string | null;
}
