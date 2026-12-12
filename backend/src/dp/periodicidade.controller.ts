import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { gravarFolha } from '../folha/gravacao-folha';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  CriarOverridePeriodicidadeDto,
  ListarOverridesDto,
} from './dto-periodicidade';
import { PeriodicidadeService } from './periodicidade.service';

// Rotas de periodicidade NR-7 (design fase 2, task 7): a tabela global e SELECT only, o que o
// escritorio muda e por override append-only assinado — so ADMIN assina; leitura e das demais.
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/periodicidade')
export class PeriodicidadeController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly periodicidade: PeriodicidadeService,
  ) {}

  @Papeis('ADMIN')
  @Post('overrides')
  @Header('Cache-Control', 'no-store')
  criar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: CriarOverridePeriodicidadeDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.periodicidade.criar(tx, ator, dto),
    );
  }

  @HttpCode(200)
  @Get('overrides')
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarOverridesDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.periodicidade.listar(tx, ator, dto.empresaClienteId),
      { usuarioId: ator.usuarioId },
    );
  }

  @HttpCode(200)
  @Get()
  @Header('Cache-Control', 'no-store')
  aplicavel(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarOverridesDto,
  ) {
    const empresaClienteId = dto.empresaClienteId;
    if (!empresaClienteId) {
      throw new BadRequestException('empresaClienteId obrigatorio');
    }
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.periodicidade.aplicavel(tx, ator, empresaClienteId),
      { usuarioId: ator.usuarioId },
    );
  }
}
