import { IsIn, IsString, IsUUID, Matches } from 'class-validator';
import {
  DESTINATARIOS_AVISO,
  type DestinatarioAviso,
} from './regras-coletivas';

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;
const ANO_FORMATO = /^\d{4}$/;

// Formato AAAA-MM-DD aqui; data inexistente e recusada no service, sem ecoar o valor.
export class CriarFeriasColetivasDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;

  @IsString({ message: 'inicio invalido' })
  @Matches(DATA_FORMATO, { message: 'inicio invalido' })
  inicio!: string;

  @IsString({ message: 'fim invalido' })
  @Matches(DATA_FORMATO, { message: 'fim invalido' })
  fim!: string;
}

export class ListarFeriasColetivasDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;

  @IsString({ message: 'ano invalido' })
  @Matches(ANO_FORMATO, { message: 'ano invalido' })
  ano!: string;
}

export class RegistrarAvisoDto {
  @IsIn(DESTINATARIOS_AVISO, { message: 'destinatario invalido' })
  destinatario!: DestinatarioAviso;

  @IsString({ message: 'em invalido' })
  @Matches(DATA_FORMATO, { message: 'em invalido' })
  em!: string;
}
