import { Controller, Get, Header, Query } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { ResumoAusenciasDto, SaldosAusenciasDto } from './dto';
import { ResumoAusenciasService } from './resumo-ausencias.service';
import { Papeis } from '../auth/papeis';

const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Modulo FERIAS. Papel: ADMIN e ANALISTA.
@RequerModulo('FERIAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('ausencias')
export class ResumoAusenciasController {
  constructor(private readonly resumo: ResumoAusenciasService) {}

  @Get('resumo')
  @SEM_CACHE()
  painel(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ResumoAusenciasDto,
  ) {
    return this.resumo.resumo(usuario.escritorioId, consulta);
  }

  @Get('saldos')
  @SEM_CACHE()
  saldos(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: SaldosAusenciasDto,
  ) {
    return this.resumo.saldos(usuario.escritorioId, consulta);
  }
}
