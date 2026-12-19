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
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { VisaoFolhaQueryDto } from './visao-folha-dto';
import { VisaoFolhaService } from './visao-folha.service';

// Rota do prefixo /ponto que vive na Folha: FolhaModule importa PontoModule, o inverso fecharia ciclo.
@Papeis('ADMIN', 'ANALISTA')
@Controller('ponto')
export class VisaoFolhaController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly visao: VisaoFolhaService,
  ) {}

  @Get(':vinculoId/visao-folha')
  @Header('Cache-Control', 'no-store')
  visaoFolha(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Query() dto: VisaoFolhaQueryDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.visao.visao(tx, ator, vinculoId, dto.ano, dto.mes),
      { usuarioId: ator.usuarioId },
    );
  }
}
