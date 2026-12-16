import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { BancoHorasService } from './banco-horas.service';
import { ExcecaoService } from './excecao.service';
import { FeriadosService } from './feriados.service';
import { JornadaService } from './jornada.service';
import {
  AjusteBancoDto,
  AnoQueryDto,
  EmpresaQueryDto,
  ExcecaoConfigDto,
  FeriadoDto,
  GravarMarcacaoDto,
  JornadaDto,
  MesQueryDto,
} from './dto';
import { MarcacoesService } from './marcacoes.service';
import { PainelHojeService } from './painel-hoje.service';
import { PendenciasService } from './pendencias.service';

// Ponto e banco de horas: tudo sob o modulo PONTO (403 se nao contratado). Ponto tem dado de jornada e
// observacao: toda resposta e nao cacheada. Papel: ADMIN e ANALISTA.
// ORDEM: rotas fixas antes das dinamicas (hoje, pendencias, banco-horas, feriados) e a dinamica
// ':vinculoId/:dia' por ultimo. Trocar a ordem faz 'feriados' cair como id de vinculo.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('PONTO')
@Controller('ponto')
export class PontoController {
  constructor(
    private readonly painel: PainelHojeService,
    private readonly pendencias: PendenciasService,
    private readonly banco: BancoHorasService,
    private readonly feriados: FeriadosService,
    private readonly jornada: JornadaService,
    private readonly marcacoes: MarcacoesService,
    private readonly excecao: ExcecaoService,
  ) {}

  @Get('hoje')
  @SEM_CACHE()
  hoje(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: EmpresaQueryDto,
  ) {
    return this.painel.hoje(usuario.escritorioId, consulta.empresaClienteId);
  }

  @Get('pendencias')
  @SEM_CACHE()
  listarPendencias(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: EmpresaQueryDto,
  ) {
    return this.pendencias.listar(
      usuario.escritorioId,
      consulta.empresaClienteId,
    );
  }

  @Post('pendencias/:vinculoId/:dia/lembrar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  lembrar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Param('dia') dia: string,
  ) {
    return this.pendencias.lembrar(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dia,
    );
  }

  @Get('banco-horas')
  @SEM_CACHE()
  bancoHoras(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: EmpresaQueryDto,
  ) {
    return this.banco.equipe(usuario.escritorioId, consulta.empresaClienteId);
  }

  @Get('feriados')
  @SEM_CACHE()
  listarFeriados(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: AnoQueryDto,
  ) {
    return this.feriados.listar(usuario.escritorioId, consulta.ano);
  }

  @Post('feriados')
  @SEM_CACHE()
  criarFeriado(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: FeriadoDto,
  ) {
    return this.feriados.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Delete('feriados/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SEM_CACHE()
  excluirFeriado(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feriados.excluir(usuario.escritorioId, usuario.usuarioId, id);
  }

  // Registro por excecao (CLT 74 par. 4o, caminho C da pesquisa 671): config so o ADMIN mexe; o
  // espelho e leitura como o resto do ponto. Fixas 'excecao/...' antes das dinamicas ':vinculoId'.
  @Get('excecao/:empresaId')
  @SEM_CACHE()
  obterExcecao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
  ) {
    return this.excecao.config(usuario.escritorioId, empresaId);
  }

  @Papeis('ADMIN')
  @Put('excecao/:empresaId')
  @SEM_CACHE()
  definirExcecao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Body() dto: ExcecaoConfigDto,
  ) {
    return this.excecao.definir(
      usuario.escritorioId,
      usuario.usuarioId,
      empresaId,
      dto,
    );
  }

  @Get('excecao/:empresaId/dias')
  @SEM_CACHE()
  espelhoExcecao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Query() consulta: MesQueryDto,
  ) {
    return this.excecao.espelho(usuario.escritorioId, empresaId, consulta.mes);
  }

  @Get(':vinculoId/jornada')
  @SEM_CACHE()
  obterJornada(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
  ) {
    return this.jornada.obter(usuario.escritorioId, vinculoId);
  }

  @Put(':vinculoId/jornada')
  @SEM_CACHE()
  gravarJornada(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: JornadaDto,
  ) {
    return this.jornada.gravar(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dto,
    );
  }

  @Get(':vinculoId/banco-horas/ajustes')
  @SEM_CACHE()
  listarAjustes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
  ) {
    return this.banco.listarAjustes(usuario.escritorioId, vinculoId);
  }

  @Post(':vinculoId/banco-horas/ajustes')
  @SEM_CACHE()
  criarAjuste(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: AjusteBancoDto,
  ) {
    return this.banco.criarAjuste(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dto,
    );
  }

  @Delete(':vinculoId/banco-horas/ajustes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SEM_CACHE()
  excluirAjuste(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.banco.excluirAjuste(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      id,
    );
  }

  @Get(':vinculoId')
  @SEM_CACHE()
  mes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Query() consulta: MesQueryDto,
  ) {
    return this.marcacoes.mes(usuario.escritorioId, vinculoId, consulta.mes);
  }

  @Put(':vinculoId/:dia')
  @SEM_CACHE()
  gravarMarcacao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Param('dia') dia: string,
    @Body() dto: GravarMarcacaoDto,
  ) {
    return this.marcacoes.gravar(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dia,
      dto,
    );
  }

  @Delete(':vinculoId/:dia')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SEM_CACHE()
  excluirMarcacao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Param('dia') dia: string,
  ) {
    return this.marcacoes.excluir(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dia,
    );
  }
}
