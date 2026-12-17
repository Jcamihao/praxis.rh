import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ConferenciaService } from './conferencia.service';
import { IndicadoresQueryDto } from './dto-conferencia';

// Conferencia antes do fechamento (DP fase 3, bloco G): scorecard derivado na hora e a
// serie de retratos gravados pelo escritorio. Rotas:
//   GET  dp/conferencia/:empresaId/indicadores            (serie, antes da rota de competencia)
//   POST dp/conferencia/:empresaId/:competencia/registro  (congela o retrato do mes)
//   GET  dp/conferencia/:empresaId/:competencia           (scorecard ao vivo)
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/conferencia')
export class ConferenciaController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly conferencia: ConferenciaService,
  ) {}

  @Get(':empresaId/indicadores')
  @Header('Cache-Control', 'no-store')
  indicadores(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Query() dto: IndicadoresQueryDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.conferencia.indicadores(tx, ator, empresaId, dto.meses),
      { usuarioId: ator.usuarioId },
    );
  }

  @Post(':empresaId/:competencia/registro')
  @Header('Cache-Control', 'no-store')
  registro(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('competencia') competencia: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.conferencia.registrar(tx, ator, empresaId, competencia),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get(':empresaId/:competencia')
  @Header('Cache-Control', 'no-store')
  conferir(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('competencia') competencia: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.conferencia.conferir(tx, ator, empresaId, competencia),
      { usuarioId: ator.usuarioId },
    );
  }
}
