import { Controller, Get, Header, Param, ParseUUIDPipe } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { SaldoFeriasService } from './saldo-ferias.service';
import { Papeis } from '../auth/papeis';

const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('FERIAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('vinculos')
export class SaldoFeriasController {
  constructor(private readonly saldo: SaldoFeriasService) {}

  @Get(':id/saldo-ferias')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.saldo.saldo(usuario.escritorioId, id);
  }
}
