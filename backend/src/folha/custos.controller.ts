import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CustosEmpresaDto } from './decimo-dto';
import { CustosService } from './custos.service';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha/empresas')
export class CustosController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly custos: CustosService,
  ) {}

  @Get(':empresaClienteId/custos')
  @Header('Cache-Control', 'no-store')
  custosAno(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('empresaClienteId', ParseUUIDPipe) empresaClienteId: string,
    @Query() dto: CustosEmpresaDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.custos.custos(tx, ator, empresaClienteId, dto.ano),
      { usuarioId: ator.usuarioId },
    );
  }
}
