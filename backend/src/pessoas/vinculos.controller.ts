import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { AtualizarVinculoDto, NaDataVinculoDto } from './dto';
import { AvisoPrevioLeituraService } from './aviso-previo-leitura.service';
import { EstabilidadeLeituraService } from './estabilidade-leitura.service';
import { VinculoHistoricoService } from './vinculo-historico.service';
import { VinculosService } from './vinculos.service';

const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('PESSOAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('vinculos')
export class VinculosController {
  constructor(
    private readonly vinculos: VinculosService,
    private readonly historico: VinculoHistoricoService,
    private readonly estabilidade: EstabilidadeLeituraService,
    private readonly avisos: AvisoPrevioLeituraService,
  ) {}

  @Patch(':id')
  @Papeis('ADMIN', 'ANALISTA')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarVinculoDto,
  ) {
    return this.vinculos.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Get(':id/historico')
  @SEM_CACHE()
  historicoDoVinculo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.historico.historico(usuario.escritorioId, id);
  }

  @Get(':id/estabilidade')
  @Papeis('ADMIN', 'ANALISTA')
  @SEM_CACHE()
  estabilidadeDoVinculo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.estabilidade.estabilidadeDoVinculo(
      usuario.escritorioId,
      id,
      new Date(),
    );
  }

  @Get(':id/aviso-previo')
  @Papeis('ADMIN', 'ANALISTA')
  @SEM_CACHE()
  avisoPrevio(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.avisos.doVinculo(usuario.escritorioId, id);
  }

  @Get(':id/excecoes')
  @Papeis('ADMIN', 'ANALISTA')
  @SEM_CACHE()
  excecoesDoVinculo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.estabilidade.excecoesDoVinculo(
      usuario.escritorioId,
      id,
      usuario.usuarioId,
    );
  }

  @Get(':id/na-data')
  @SEM_CACHE()
  naData(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() consulta: NaDataVinculoDto,
  ) {
    return this.historico.naData(usuario.escritorioId, id, consulta.data);
  }
}
