import { IsIn, IsOptional } from 'class-validator';
import { ESTADOS_PENDENCIA, type EstadoPendencia } from './tipos';

export class ListarPendenciasDto {
  @IsOptional()
  @IsIn(ESTADOS_PENDENCIA, { message: 'estado invalido' })
  estado?: EstadoPendencia;
}
