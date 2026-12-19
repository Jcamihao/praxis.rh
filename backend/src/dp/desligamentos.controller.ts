import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  StreamableFile,
  UseFilters,
} from '@nestjs/common';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { DesligamentosService } from './desligamentos.service';
import {
  EstadoDesligamentoDto,
  MotivoDesligamentoDto,
  PagamentoDesligamentoDto,
  PainelDesligamentosDto,
} from './dto-desligamento';

// Desligamento assistido (DP fase 4, bloco H). O processo nasce sob demanda no GET; as rotas
// de escrita mudam so motivo, pagamento e estado. Dados de DP com no-store.
//   GET  dp/desligamentos?empresaId=
//   GET  dp/desligamentos/:vinculoId
//   GET  dp/desligamentos/:vinculoId/dossie
//   PUT  dp/desligamentos/:vinculoId/motivo
//   PUT  dp/desligamentos/:vinculoId/pagamento
//   PUT  dp/desligamentos/:vinculoId/estado
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/desligamentos')
export class DesligamentosController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly desligamentos: DesligamentosService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  painel(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: PainelDesligamentosDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.desligamentos.painel(tx, ator, dto.empresaId),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get(':vinculoId')
  @Header('Cache-Control', 'no-store')
  detalhe(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.desligamentos.detalhe(tx, ator, vinculoId),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get(':vinculoId/dossie')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @UseFilters(LimiteExcedidoFilter)
  async dossie(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
  ): Promise<StreamableFile> {
    const { csv, nomeArquivo } = await this.tenant.run(
      ator.escritorioId,
      (tx) => this.desligamentos.dossie(tx, ator, vinculoId),
      { usuarioId: ator.usuarioId },
    );
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${nomeArquivo}"`,
    });
  }

  @Put(':vinculoId/motivo')
  @Header('Cache-Control', 'no-store')
  motivo(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: MotivoDesligamentoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.desligamentos.definirMotivo(tx, ator, vinculoId, dto.motivo),
      { usuarioId: ator.usuarioId },
    );
  }

  @Put(':vinculoId/pagamento')
  @Header('Cache-Control', 'no-store')
  pagamento(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: PagamentoDesligamentoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) =>
        this.desligamentos.definirPagamento(tx, ator, vinculoId, dto.pagoEm),
      { usuarioId: ator.usuarioId },
    );
  }

  @Put(':vinculoId/estado')
  @Header('Cache-Control', 'no-store')
  estado(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: EstadoDesligamentoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.desligamentos.definirEstado(tx, ator, vinculoId, dto.estado),
      { usuarioId: ator.usuarioId },
    );
  }
}
