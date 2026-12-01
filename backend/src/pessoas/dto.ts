import { Transform } from 'class-transformer';
import { IsString, Length, MaxLength } from 'class-validator';

// Espacos nas pontas saem antes de validar: nome so com espacos vira vazio e e recusado.
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CriarPessoaDto {
  @Transform(aparado)
  @IsString()
  @Length(1, 120)
  nome!: string;
}

// Termo vazio e valido: devolve as pessoas mais recentes. O termo vai no corpo, nunca na URL.
export class BuscarPessoaDto {
  @Transform(aparado)
  @IsString()
  @MaxLength(120)
  termo!: string;
}
