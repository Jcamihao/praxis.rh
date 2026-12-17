import { IsString } from 'class-validator';
import { Bytes } from '../comum/validacao';

// Corpo do aceite. Formato do token e regra de convite ficam no service (contagem de falha por IP).
export class AceitarConviteDto {
  @IsString()
  token!: string;

  // So o formato (1..72 bytes). A politica de senha roda no service, depois de achar o convite.
  @Bytes(1, 72)
  senha!: string;
}
