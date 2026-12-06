import { IsBoolean, Matches } from 'class-validator';

// Formato do tipo (contrato 3.2): 1 a 40 caracteres, so A-Z, 0-9 e _. Repeticao confere o service.
export class ItemModeloDto {
  @Matches(/^[A-Z0-9_]{1,40}$/)
  tipo!: string;

  @IsBoolean()
  obrigatorio!: boolean;
}
