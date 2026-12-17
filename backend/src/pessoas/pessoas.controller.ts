import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import {
  AtualizarPessoaDto,
  BuscarPessoaDto,
  CriarPessoaDto,
  CriarVinculoDto,
  ListarPessoasDto,
  PainelPessoasDto,
  PanoramaQueryDto,
  VencendoDto,
} from './dto';
import {
  DIAS_PADRAO_VENCENDO,
  DocumentosVencendoService,
} from './documentos-vencendo.service';
import { PainelPessoasService } from './painel-pessoas.service';
import { PanoramaPessoasService } from './panorama-pessoas.service';
import { PessoasCadastroService } from './pessoas-cadastro.service';
import { PessoasService } from './pessoas.service';
import { VinculosService } from './vinculos.service';

// Dado pessoal: toda resposta e nao cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Fixas (GET sem id, POST buscar) antes das dinamicas (:id). Nenhuma rota fixa colide com ':id'.
@RequerModulo('PESSOAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('pessoas')
export class PessoasController {
  constructor(
    private readonly pessoas: PessoasService,
    private readonly cadastro: PessoasCadastroService,
    private readonly vinculos: VinculosService,
    private readonly painel: PainelPessoasService,
    private readonly panoramaPessoas: PanoramaPessoasService,
    private readonly vencimentos: DocumentosVencendoService,
  ) {}

  @Post()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarPessoaDto,
  ) {
    return this.pessoas.criar(
      usuario.escritorioId,
      usuario.usuarioId,
      dto.nome,
    );
  }

  @Post('buscar')
  @HttpCode(200)
  buscar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: BuscarPessoaDto,
  ) {
    return this.pessoas.buscar(usuario.escritorioId, dto.termo);
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarPessoasDto,
  ) {
    return this.cadastro.listar(usuario.escritorioId, consulta);
  }

  // Fixa: antes de ':id' (senao "painel" cairia no ParseUUIDPipe).
  @Get('painel')
  @SEM_CACHE()
  painelDePessoas(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: PainelPessoasDto,
  ) {
    return this.painel.painel(usuario.escritorioId, consulta);
  }

  // Fixa: antes de ':id' (senao "vencendo" cairia no ParseUUIDPipe).
  @Papeis('ADMIN', 'ANALISTA')
  @Get('vencendo')
  @SEM_CACHE()
  documentosVencendo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: VencendoDto,
  ) {
    return this.vencimentos.listar(
      usuario.escritorioId,
      consulta.dias ?? DIAS_PADRAO_VENCENDO,
    );
  }

  // Perfil 360 (P1): o detalhe do cadastro + blocos por vinculo num request so. A rota tem
  // dois segmentos, nao colide com ':id'; vem antes por ordem de leitura, como as fixas.
  @Get(':id/panorama')
  @SEM_CACHE()
  panorama(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() consulta: PanoramaQueryDto,
  ) {
    return this.panoramaPessoas.panorama(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      consulta.mes,
    );
  }

  @Get(':id')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cadastro.obter(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Patch(':id')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarPessoaDto,
  ) {
    return this.cadastro.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Post(':id/vinculos')
  @SEM_CACHE()
  criarVinculo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CriarVinculoDto,
  ) {
    return this.vinculos.criar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }
}
