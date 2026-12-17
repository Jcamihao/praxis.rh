import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseFilters,
} from '@nestjs/common';
import { Papeis } from '../auth/papeis';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { ExportacaoService } from '../exportacao/exportacao.service';
import { RequerModulo } from '../modulos/requer-modulo';
import { AdmissoesService } from './admissoes.service';
import { ConferenciaService } from './conferencia.service';
import { LimiteBusca } from './limite-busca';
import {
  BuscarAdmissoesDto,
  ConferirDocumentoDto,
  CriarAdmissaoDto,
  DefinirValidadeDto,
  EnviarEmailLinkDto,
  ListarAdmissoesDto,
} from './dto';

// Toda resposta do painel traz dado pessoal ou o token do link: nunca cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('ADMISSAO')
@Papeis('ADMIN', 'ANALISTA')
@Controller('admissoes')
export class AdmissoesController {
  constructor(
    private readonly admissoes: AdmissoesService,
    private readonly conferencia: ConferenciaService,
    private readonly exportacao: ExportacaoService,
    private readonly limiteBusca: LimiteBusca,
  ) {}

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarAdmissaoDto,
  ) {
    return this.admissoes.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Post(':id/link')
  @SEM_CACHE()
  novoLink(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnviarEmailLinkDto,
  ) {
    return this.admissoes.novoLink(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      { enviarEmail: dto.enviarEmail },
    );
  }

  @Post(':id/lembrar')
  @SEM_CACHE()
  lembrar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admissoes.lembrar(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarAdmissoesDto,
  ) {
    return this.admissoes.listar(usuario.escritorioId, consulta);
  }

  @Post('buscar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  @UseFilters(LimiteExcedidoFilter)
  buscar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() consulta: BuscarAdmissoesDto,
  ) {
    this.limiteBusca.contar(usuario.usuarioId);
    return this.admissoes.buscar(usuario.escritorioId, consulta);
  }

  // Declara antes de ':id' para 'indicadores' nao cair no ParseUUIDPipe.
  @Get('indicadores')
  @SEM_CACHE()
  indicadores(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.admissoes.indicadores(usuario.escritorioId);
  }

  @Get('inicio')
  @SEM_CACHE()
  inicio(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.admissoes.inicio(usuario.escritorioId);
  }

  @Get(':id')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admissoes.obter(usuario.escritorioId, id);
  }

  @Post(':id/documentos/:docId/aprovar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  aprovar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: ConferirDocumentoDto,
  ) {
    return this.conferencia.aprovar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      docId,
      dto.validade,
    );
  }

  @Post(':id/documentos/:docId/ilegivel')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  marcarIlegivel(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: ConferirDocumentoDto,
  ) {
    return this.conferencia.marcarIlegivel(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      docId,
      dto.validade,
    );
  }

  // Validade de documento APROVADO, em qualquer estado da admissao exceto CANCELADA.
  @Patch(':id/documentos/:docId/validade')
  @Papeis('ADMIN', 'ANALISTA')
  @SEM_CACHE()
  definirValidade(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: DefinirValidadeDto,
  ) {
    return this.conferencia.definirValidade(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      docId,
      dto.validade,
    );
  }

  @Get(':id/documentos/:docId/arquivo')
  @SEM_CACHE()
  @Header('X-Content-Type-Options', 'nosniff')
  async lerArquivo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ): Promise<StreamableFile> {
    const { bytes, mime } = await this.conferencia.lerArquivo(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      docId,
    );
    return new StreamableFile(bytes, { type: mime, disposition: 'attachment' });
  }

  @Post(':id/exportar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  @Header('X-Content-Type-Options', 'nosniff')
  @UseFilters(LimiteExcedidoFilter)
  async exportar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { csv, nomeArquivo } = await this.exportacao.exportar(
      { escritorioId: usuario.escritorioId, usuarioId: usuario.usuarioId },
      id,
    );
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${nomeArquivo}"`,
    });
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  cancelar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.conferencia.cancelar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
    );
  }
}
