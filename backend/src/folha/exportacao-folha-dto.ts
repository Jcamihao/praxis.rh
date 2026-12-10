import { IsUUID, Matches } from 'class-validator';

// Competencia no formato AAAA-MM com mes de 01 a 12. Campo a mais e recusado pelo ValidationPipe.
export class ExportarFolhaDto {
  @IsUUID()
  empresaClienteId!: string;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  competencia!: string;
}
