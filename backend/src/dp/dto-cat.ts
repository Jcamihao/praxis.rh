import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { TIPOS_CAT } from './campos-cat';

const DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export class CriarCatDto {
  @IsUUID('all', { message: 'vinculoId invalido' })
  vinculoId!: string;

  @Matches(DATA_HORA, { message: 'ocorridoEm invalido' })
  ocorridoEm!: string;

  @IsIn(TIPOS_CAT, { message: 'tipo invalido' })
  tipo!: (typeof TIPOS_CAT)[number];

  @IsString({ message: 'natureza invalida' })
  @MaxLength(300, { message: 'natureza deve ter ate 300 caracteres' })
  natureza!: string;

  @IsOptional()
  @IsUUID('all', { message: 'afastamentoId invalido' })
  afastamentoId?: string;
}

export class ListarCatsDto {
  @IsOptional()
  @IsIn(['aberta', 'enviada'], { message: 'estado invalido' })
  estado?: 'aberta' | 'enviada';
}
