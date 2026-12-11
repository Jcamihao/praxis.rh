import {
  Body,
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
import { AfastamentosService } from './afastamentos.service';
import {
  CriarAfastamentoDto,
  ListarAfastamentosDto,
  ProrrogarAfastamentoDto,
} from './dto-afastamento';
import { gravarFolha } from '../folha/gravacao-folha';

// Rotas do bloco D (plano DP fase 1, task 3). Respostas sempre com o prazo vigente calculado
// da tabela; dado cifrado sai decifrado e a leitura e auditada (LEU) no service.
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/afastamentos')
export class AfastamentosController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly afastamentos: AfastamentosService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  criar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: CriarAfastamentoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.afastamentos.criar(tx, ator, dto),
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarAfastamentosDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.afastamentos.listar(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get(':id/prazo')
  @Header('Cache-Control', 'no-store')
  prazo(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.afastamentos.prazo(tx, ator, id),
      { usuarioId: ator.usuarioId },
    );
  }

  @Post(':id/prorrogacoes')
  @Header('Cache-Control', 'no-store')
  prorrogar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProrrogarAfastamentoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.afastamentos.prorrogar(tx, ator, id, dto),
    );
  }
}
